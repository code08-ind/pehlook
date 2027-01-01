-- Deletion and export (FR-41), and the clean-up of files that nothing needs (NFR-07).

CREATE EXTENSION IF NOT EXISTS pg_net;

-- Files -------------------------------------------------------------------------------------------

-- Files to delete from storage. A name is added in the same transaction that stops using the file,
-- so a crash can't leave one behind. It holds no personal data and outlives the account.
CREATE TABLE file_deletions (
  storage_key text PRIMARY KEY,
  due_at timestamptz NOT NULL,
  tries integer NOT NULL DEFAULT 0
);
CREATE INDEX file_deletions_due_idx ON file_deletions (due_at);
ALTER TABLE file_deletions ENABLE ROW LEVEL SECURITY;

/* Something may still be writing some files: a phone has an upload link for 10 minutes, and a
   preview worker saves a picture within 90 seconds. Those wait until nobody can. */
CREATE FUNCTION public.delete_file(p_key text, p_wait interval DEFAULT NULL) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO public.file_deletions AS f (storage_key, due_at) VALUES (p_key, now() + coalesce(p_wait,
    CASE WHEN p_key LIKE 'new/%' THEN interval '11 minutes' WHEN p_key LIKE 'made/%' THEN interval '10 minutes'
      ELSE interval '0' END))
  ON CONFLICT (storage_key) DO UPDATE SET due_at = greatest(f.due_at, excluded.due_at)
$$;

/* Call this before saving a file that no row names yet. It is deleted in an hour, unless a row does. */
CREATE FUNCTION public.expect_file(p_key text) RETURNS void
LANGUAGE sql SET search_path = '' AS $$ SELECT public.delete_file(p_key, interval '1 hour') $$;

/* The next files to delete. Each comes back in 10 minutes if `files_deleted` is not called for it. */
CREATE FUNCTION public.take_due_files(p_limit integer) RETURNS jsonb
LANGUAGE sql SET search_path = '' AS $$
  WITH taken AS (
    UPDATE public.file_deletions SET due_at = now() + interval '10 minutes', tries = tries + 1
    WHERE storage_key IN (SELECT storage_key FROM public.file_deletions WHERE due_at <= now()
      ORDER BY due_at LIMIT p_limit FOR UPDATE SKIP LOCKED)
    RETURNING storage_key)
  SELECT coalesce(jsonb_agg(storage_key), '[]') FROM taken
$$;
CREATE FUNCTION public.files_deleted(p_keys text[]) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  DELETE FROM public.file_deletions WHERE storage_key = ANY (p_keys)
$$;

-- Requests ----------------------------------------------------------------------------------------

ALTER TABLE data_requests
  ADD COLUMN taken_until timestamptz,
  ADD COLUMN tries integer NOT NULL DEFAULT 0,
  -- An export can be downloaded until then.
  ADD COLUMN files_until timestamptz;
CREATE INDEX data_requests_user_idx ON data_requests (user_id);
CREATE INDEX data_requests_waiting_idx ON data_requests (requested_at) WHERE status IN ('open', 'running');

-- An export is one or more ZIP files, so that a function never holds too much at once.
CREATE TABLE export_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES data_requests(id) ON DELETE CASCADE,
  number integer NOT NULL,
  media_ids uuid[] NOT NULL,
  storage_key text UNIQUE,
  byte_size bigint,
  UNIQUE (request_id, number)
);
ALTER TABLE export_parts ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.export_part_gone() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.delete_file(OLD.storage_key);
  RETURN NULL;
END
$$;
CREATE TRIGGER export_part_gone AFTER DELETE ON export_parts
  FOR EACH ROW WHEN (OLD.storage_key IS NOT NULL) EXECUTE FUNCTION export_part_gone();

/* Whatever changes a photo's row, its file follows. So do exports with a copy of the photo: a
   finished one ends, and one that is being made starts again without it. */
CREATE FUNCTION public.follow_media_file() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_gone boolean := TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.status IN ('deleted', 'rejected'));
  v_exports uuid[];
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.status <> 'deleted' AND (v_gone OR NEW.storage_key <> OLD.storage_key) THEN
    PERFORM public.delete_file(OLD.storage_key);
  END IF;
  IF TG_OP <> 'DELETE' AND NOT v_gone THEN
    DELETE FROM public.file_deletions WHERE storage_key = NEW.storage_key;
  END IF;
  IF v_gone AND OLD.status = 'ready' THEN
    SELECT array_agg(DISTINCT request_id) INTO v_exports
      FROM public.export_parts WHERE media_ids @> ARRAY[OLD.id];
    IF v_exports IS NOT NULL THEN
      DELETE FROM public.export_parts WHERE request_id = ANY (v_exports);
      UPDATE public.data_requests SET files_until = now() WHERE id = ANY (v_exports) AND status = 'done';
    END IF;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER follow_media_file AFTER INSERT OR UPDATE OF status, storage_key OR DELETE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION follow_media_file();

/* Pictures of tries that are not shown, which a worker that died may have left. */
CREATE FUNCTION public.drop_unused_tries() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.delete_file('made/' || a.id) FROM public.preview_attempts a
    WHERE a.preview_id = NEW.id AND NOT EXISTS (
      SELECT FROM public.media_assets m WHERE m.id = NEW.result_media_id AND m.storage_key = 'made/' || a.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER drop_unused_tries AFTER UPDATE OF status ON previews
  FOR EACH ROW WHEN (OLD.status <> NEW.status AND NEW.status IN ('ready', 'declined', 'failed', 'cancelled'))
  EXECUTE FUNCTION drop_unused_tries();

CREATE FUNCTION public.try_gone() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.delete_file('made/' || OLD.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER try_gone AFTER DELETE ON preview_attempts FOR EACH ROW EXECUTE FUNCTION try_gone();

-- One photo or preview ----------------------------------------------------------------------------

/* Removes previews with their pictures, and returns the names of the files. */
CREATE FUNCTION public.remove_previews(p_ids uuid[]) RETURNS text[]
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_keys text[];
BEGIN
  -- First cancelled, so that the credit of one that has not ended goes back.
  UPDATE public.previews SET status = 'cancelled', completed_at = now()
    WHERE id = ANY (p_ids) AND status IN ('queued', 'checking_input', 'generating', 'checking_output');
  WITH gone AS (
    UPDATE public.media_assets SET status = 'deleted', deleted_at = now()
    WHERE status <> 'deleted' AND id IN (
      SELECT result_media_id FROM public.previews WHERE id = ANY (p_ids)
      UNION ALL SELECT photo_media_id FROM public.reality_checks WHERE preview_id = ANY (p_ids))
    RETURNING storage_key)
  SELECT coalesce(array_agg(storage_key), '{}') INTO v_keys FROM gone;
  DELETE FROM public.previews WHERE id = ANY (p_ids);
  RETURN v_keys;
END
$$;

/* One that is being made has to end first: it has already cost money. */
CREATE FUNCTION public.delete_preview(p_user uuid, p_id uuid) RETURNS text[]
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_status public.preview_status;
BEGIN
  SELECT status INTO v_status FROM public.previews
    WHERE id = p_id AND user_id = p_user AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
  ELSIF v_status IN ('checking_input', 'generating', 'checking_output') THEN
    RAISE EXCEPTION 'it is being made' USING ERRCODE = 'PH002';
  END IF;
  RETURN public.remove_previews(ARRAY[p_id]);
END
$$;

/* The previews that show a photo: of this person, in this space, or the picture itself. */
CREATE FUNCTION public.previews_of_photo(p_user uuid, p_id uuid) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(id), '{}') FROM public.previews
  WHERE user_id = p_user AND deleted_at IS NULL AND (subject_media_id = p_id OR result_media_id = p_id
    OR space_id IN (SELECT id FROM public.spaces WHERE user_id = p_user AND photo_media_id = p_id))
$$;

/* A photo goes with the previews made from it, also those being made now. Asking again is fine. */
CREATE FUNCTION public.delete_photo(p_user uuid, p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_photo public.media_assets;
  v_previews uuid[] := public.previews_of_photo(p_user, p_id);
  v_keys text[];
BEGIN
  SELECT * INTO v_photo FROM public.media_assets WHERE id = p_id AND owner_user_id = p_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
  END IF;
  -- Previews before photos, in the same order as a worker.
  v_keys := public.remove_previews(v_previews);
  UPDATE public.media_assets SET status = 'deleted', deleted_at = now() WHERE id = p_id AND status <> 'deleted';
  RETURN jsonb_build_object('previews', cardinality(v_previews),
    'files', to_jsonb(v_keys || v_photo.storage_key || ('new/' || p_id)));
END
$$;

-- Asking ------------------------------------------------------------------------------------------

/* An export or the deletion of the account. Asking for a deletion signs the person out everywhere. */
CREATE FUNCTION public.ask_data_request(p_user uuid, p_key uuid, p_kind text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid;
BEGIN
  PERFORM FROM public.users WHERE id = p_user FOR UPDATE;
  v_saved := public.claim_key(p_user, p_key, 'POST /me/data-requests', jsonb_build_object('kind', p_kind), v_id);
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  IF EXISTS (SELECT FROM public.data_requests
      WHERE user_id = p_user AND kind = p_kind AND status IN ('open', 'running')) THEN
    RAISE EXCEPTION 'one is already being made' USING ERRCODE = 'PH002';
  END IF;
  INSERT INTO public.data_requests (id, user_id, kind) VALUES (v_id, p_user, p_kind);
  IF p_kind = 'delete_account' THEN
    UPDATE public.users SET status = 'deletion_pending', updated_at = now() WHERE id = p_user;
    DELETE FROM auth.sessions WHERE user_id = p_user;
    UPDATE public.previews SET status = 'cancelled', completed_at = now() WHERE user_id = p_user
      AND status IN ('queued', 'checking_input', 'generating', 'checking_output');
  END IF;
  RETURN v_id;
END
$$;

/* The next request to work on, for 5 minutes. An account waits for 3 minutes, until no request that
   began before the sign-out can still save something. A deletion is never given up. */
CREATE FUNCTION public.take_data_request() RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_request public.data_requests;
BEGIN
  UPDATE public.data_requests SET status = 'failed', completed_at = now()
    WHERE kind = 'export' AND status = 'running' AND tries >= 5 AND taken_until <= now();
  UPDATE public.data_requests SET status = 'running', tries = tries + 1,
      taken_until = now() + interval '5 minutes'
    WHERE id = (
      SELECT r.id FROM public.data_requests r JOIN public.users u ON u.id = r.user_id
      WHERE r.status IN ('open', 'running') AND (r.taken_until IS NULL OR r.taken_until <= now())
        AND CASE r.kind WHEN 'export' THEN u.status IN ('active', 'suspended')
          ELSE r.requested_at <= now() - interval '3 minutes' END
      ORDER BY r.kind, r.requested_at LIMIT 1 FOR UPDATE OF r SKIP LOCKED)
    RETURNING * INTO v_request;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('id', v_request.id, 'kind', v_request.kind, 'userId', v_request.user_id);
END
$$;

-- Export ------------------------------------------------------------------------------------------

/* Everything Pehlook keeps about a person, without keys and the names of files. A test compares the
   list with the tables that belong to people, so a new table can't be forgotten. */
CREATE FUNCTION public.personal_data(p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'users', (SELECT to_jsonb(t) FROM public.users t WHERE id = p_user),
    'user_profiles', (SELECT to_jsonb(t) - 'user_id' FROM public.user_profiles t WHERE user_id = p_user),
    'consents', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.consents t WHERE user_id = p_user),
    'devices', (SELECT jsonb_agg(to_jsonb(t) - ARRAY['user_id', 'push_token']) FROM public.devices t WHERE user_id = p_user),
    'media_assets', (SELECT jsonb_agg(to_jsonb(t) - ARRAY['owner_user_id', 'owner_shop_id', 'storage_key', 'sha256'])
      FROM public.media_assets t WHERE owner_user_id = p_user AND status = 'ready'),
    'products', (SELECT jsonb_agg((to_jsonb(t) - ARRAY['created_by_user_id', 'created_by_shop_id']) || jsonb_build_object(
        'variants', (SELECT jsonb_agg(to_jsonb(v) - 'product_id') FROM public.product_variants v WHERE v.product_id = t.id),
        'facts', (SELECT jsonb_agg(to_jsonb(f) - 'product_id') FROM public.product_facts f WHERE f.product_id = t.id),
        'photos', (SELECT jsonb_agg(to_jsonb(m) - 'product_id') FROM public.product_media m WHERE m.product_id = t.id)))
      FROM public.products t WHERE created_by_user_id = p_user),
    'scans', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.scans t WHERE user_id = p_user),
    'owned_items', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.owned_items t WHERE user_id = p_user AND deleted_at IS NULL),
    'spaces', (SELECT jsonb_agg((to_jsonb(t) - ARRAY['user_id', 'shop_id']) || jsonb_build_object(
        'measurements', (SELECT jsonb_agg(to_jsonb(m) - 'space_id') FROM public.space_measurements m WHERE m.space_id = t.id),
        'route', (SELECT jsonb_agg(to_jsonb(r) - 'space_id') FROM public.route_segments r WHERE r.space_id = t.id),
        'layouts', (SELECT jsonb_agg(to_jsonb(l) - 'space_id') FROM public.layouts l WHERE l.space_id = t.id)))
      FROM public.spaces t WHERE user_id = p_user AND deleted_at IS NULL),
    'checks', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.checks t WHERE user_id = p_user),
    'previews', (SELECT jsonb_agg((to_jsonb(t) - ARRAY['user_id', 'run_key', 'job_queue', 'job_message']) || jsonb_build_object(
        'items', (SELECT jsonb_agg(to_jsonb(i) - 'preview_id') FROM public.preview_items i WHERE i.preview_id = t.id)))
      FROM public.previews t WHERE user_id = p_user AND deleted_at IS NULL),
    'preview_participants', (SELECT jsonb_agg(to_jsonb(t) - ARRAY['user_id', 'invite_token_hash'])
      FROM public.preview_participants t WHERE user_id = p_user),
    'lists', (SELECT jsonb_agg((to_jsonb(t) - 'user_id') || jsonb_build_object(
        'items', (SELECT jsonb_agg(to_jsonb(i) - 'list_id') FROM public.list_items i WHERE i.list_id = t.id)))
      FROM public.lists t WHERE user_id = p_user),
    'polls', (SELECT jsonb_agg((to_jsonb(t) - ARRAY['user_id', 'token_hash']) || jsonb_build_object(
        'options', (SELECT jsonb_agg(to_jsonb(o) - 'poll_id') FROM public.poll_options o WHERE o.poll_id = t.id)))
      FROM public.polls t WHERE user_id = p_user),
    'gift_requests', (SELECT jsonb_agg(to_jsonb(t) - ARRAY['user_id', 'token_hash']) FROM public.gift_requests t WHERE user_id = p_user),
    'reality_checks', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.reality_checks t WHERE user_id = p_user),
    'credit_accounts', (SELECT (to_jsonb(t) - ARRAY['user_id', 'shop_id']) || jsonb_build_object(
        'entries', (SELECT jsonb_agg(to_jsonb(e) - 'account_id' ORDER BY e.created_at) FROM public.credit_entries e WHERE e.account_id = t.id))
      FROM public.credit_accounts t WHERE user_id = p_user),
    'assistant_threads', (SELECT jsonb_agg((to_jsonb(t) - 'user_id') || jsonb_build_object(
        'messages', (SELECT jsonb_agg(to_jsonb(m) - 'thread_id') FROM public.assistant_messages m WHERE m.thread_id = t.id)))
      FROM public.assistant_threads t WHERE user_id = p_user),
    'reminders', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.reminders t WHERE user_id = p_user),
    'feedback', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.feedback t WHERE user_id = p_user),
    'abuse_reports', (SELECT jsonb_agg(to_jsonb(t) - 'reporter_user_id') FROM public.abuse_reports t WHERE reporter_user_id = p_user),
    'shop_members', (SELECT jsonb_agg(to_jsonb(t) - 'user_id') FROM public.shop_members t WHERE user_id = p_user),
    'data_requests', (SELECT jsonb_agg(jsonb_build_object('kind', kind, 'status', status, 'requested_at', requested_at))
      FROM public.data_requests WHERE user_id = p_user))
$$;

/* What the next ZIP file holds. NULL when all are made. The first call divides the photos. */
CREATE FUNCTION public.next_export_part(p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_user uuid;
  v_part public.export_parts;
  v_of integer;
  v_key text;
BEGIN
  SELECT user_id INTO v_user FROM public.data_requests
    WHERE id = p_request AND kind = 'export' AND status = 'running' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (SELECT FROM public.export_parts WHERE request_id = p_request) THEN
    INSERT INTO public.export_parts (request_id, number, media_ids)
    SELECT p_request, row_number() OVER (ORDER BY place), ids FROM (
      SELECT before / (40 * 1024 * 1024) AS place, array_agg(id ORDER BY created_at, id) AS ids FROM (
        SELECT id, created_at, (sum(coalesce(byte_size, 0)) OVER (ORDER BY created_at, id)
          - coalesce(byte_size, 0))::bigint AS before
        FROM public.media_assets WHERE owner_user_id = v_user AND status = 'ready'
          AND (expires_at IS NULL OR expires_at > now())) m
      GROUP BY 1
      UNION ALL SELECT 0, '{}' WHERE NOT EXISTS (SELECT FROM public.media_assets
        WHERE owner_user_id = v_user AND status = 'ready' AND (expires_at IS NULL OR expires_at > now()))) p;
  END IF;
  SELECT count(*) INTO v_of FROM public.export_parts WHERE request_id = p_request;
  SELECT * INTO v_part FROM public.export_parts
    WHERE request_id = p_request AND storage_key IS NULL ORDER BY number LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  v_key := 'exports/' || gen_random_uuid() || '/pehlook-' || v_part.number || '-of-' || v_of || '.zip';
  PERFORM public.expect_file(v_key);
  RETURN jsonb_build_object('id', v_part.id, 'key', v_key,
    'data', CASE WHEN v_part.number = 1 THEN public.personal_data(v_user) END,
    'photos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'key', storage_key,
        'mimeType', mime_type) ORDER BY created_at, id), '[]')
      FROM public.media_assets WHERE id = ANY (v_part.media_ids) AND status = 'ready'));
END
$$;

/* Keeps a ZIP file. False if a photo in it was deleted meanwhile, and then it must not be kept. */
CREATE FUNCTION public.finish_export_part(p_part uuid, p_key text, p_size bigint) RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_request uuid;
BEGIN
  UPDATE public.export_parts SET storage_key = p_key, byte_size = p_size
    WHERE id = p_part AND storage_key IS NULL RETURNING request_id INTO v_request;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  DELETE FROM public.file_deletions WHERE storage_key = p_key;
  IF EXISTS (SELECT FROM public.export_parts WHERE request_id = v_request AND storage_key IS NULL) THEN
    UPDATE public.data_requests SET taken_until = NULL, tries = 0 WHERE id = v_request;
  ELSE
    UPDATE public.data_requests SET status = 'done', completed_at = now(), taken_until = NULL,
      files_until = now() + interval '7 days' WHERE id = v_request;
  END IF;
  RETURN true;
END
$$;

-- Deleting an account -----------------------------------------------------------------------------

/* Every file of a person. They are deleted before the rows. */
CREATE FUNCTION public.files_of_user(p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(key), '[]') FROM (
    SELECT storage_key AS key FROM public.media_assets WHERE owner_user_id = p_user
    UNION SELECT 'made/' || a.id FROM public.preview_attempts a
      JOIN public.previews p ON p.id = a.preview_id WHERE p.user_id = p_user
    UNION SELECT e.storage_key FROM public.export_parts e
      JOIN public.data_requests r ON r.id = e.request_id WHERE r.user_id = p_user AND e.storage_key IS NOT NULL) f
$$;

/* Deletes everything of a person whose request this is, and returns where to send the last email.
   It finds the tables by their link to `users`, so that a new one can't be forgotten. An empty row
   stays in `users`, because requests and the audit log name its ID. */
CREATE FUNCTION public.erase_user(p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user public.users;
  v_table record;
BEGIN
  SELECT u.* INTO v_user FROM public.users u JOIN public.data_requests r ON r.user_id = u.id
    WHERE r.id = p_request AND r.kind = 'delete_account' AND r.status = 'running'
      AND u.status = 'deletion_pending' FOR UPDATE OF u;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'nobody asked for this' USING ERRCODE = 'PH002';
  END IF;

  -- A picture that others made with this person.
  UPDATE public.media_assets SET status = 'deleted', deleted_at = now() WHERE status <> 'deleted' AND id IN (
    SELECT p.result_media_id FROM public.previews p JOIN public.preview_participants w ON w.preview_id = p.id
    WHERE w.user_id = v_user.id);
  -- So that a shop gets back what it paid for one that never came.
  UPDATE public.previews SET status = 'cancelled', completed_at = now() WHERE user_id = v_user.id
    AND status IN ('queued', 'checking_input', 'generating', 'checking_output');

  FOR v_table IN
    SELECT c.conrelid::regclass AS name, a.attname AS field, c.confdeltype = 'c' AS theirs
    FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass AND c.confdeltype IN ('c', 'n')
    ORDER BY c.confdeltype, c.conrelid::regclass::text
  LOOP
    IF v_table.theirs THEN
      EXECUTE format('DELETE FROM %s WHERE %I = $1', v_table.name, v_table.field) USING v_user.id;
    ELSE
      -- Items they added for themselves go; what everyone uses stays, without their name.
      DELETE FROM public.products WHERE created_by_user_id = v_user.id AND visibility <> 'public';
      EXECUTE format('UPDATE %s SET %I = NULL WHERE %I = $1', v_table.name, v_table.field, v_table.field)
        USING v_user.id;
    END IF;
  END LOOP;
  DELETE FROM public.export_parts WHERE request_id IN (SELECT id FROM public.data_requests WHERE user_id = v_user.id);
  UPDATE public.data_requests SET files_until = now() WHERE user_id = v_user.id AND files_until > now();
  DELETE FROM public.rate_limits WHERE key LIKE '%:' || v_user.id;

  -- The sign-in service has its own log, with the email in it.
  DELETE FROM auth.audit_log_entries WHERE payload ->> 'actor_id' = v_user.id::text
    OR payload ->> 'actor_username' = v_user.email::text OR payload -> 'traits' ->> 'user_id' = v_user.id::text;
  DELETE FROM auth.flow_state WHERE user_id = v_user.id;
  DELETE FROM auth.users WHERE id = v_user.id;

  UPDATE public.users SET email = NULL, display_name = NULL, locale = DEFAULT, adult_declared_at = NULL,
    status = 'deleted', deleted_at = now(), updated_at = now() WHERE id = v_user.id;
  UPDATE public.data_requests SET status = 'done', completed_at = now(), taken_until = NULL WHERE id = p_request;
  INSERT INTO public.audit_events (actor_type, action, target_type, target_id)
    VALUES ('system', 'account.deleted', 'data_request', p_request);
  RETURN jsonb_build_object('email', v_user.email, 'locale', v_user.locale);
END
$$;

-- Timed jobs --------------------------------------------------------------------------------------

/* Ends everything whose time is over. The triggers above queue the files. */
CREATE FUNCTION public.clean_up() RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE public.media_assets SET status = 'deleted', deleted_at = now()
    WHERE status <> 'deleted' AND expires_at <= now();
  DELETE FROM public.media_assets WHERE status = 'deleted' AND deleted_at < now() - interval '1 day';
  DELETE FROM public.owned_items WHERE deleted_at < now() - interval '1 day';
  DELETE FROM public.spaces WHERE deleted_at < now() - interval '1 day';
  DELETE FROM public.export_parts WHERE request_id IN (SELECT id FROM public.data_requests WHERE files_until <= now());
  DELETE FROM public.gift_requests WHERE expires_at <= now();
  DELETE FROM public.idempotency_keys WHERE expires_at <= now();
  DELETE FROM public.audit_events WHERE created_at < now() - interval '1 year';
$$;
SELECT cron.schedule('clean-up', '50 * * * *', 'SELECT public.clean_up()');
SELECT cron.schedule('cron-history', '35 20 * * *',
  $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days'$$);

/* Asks the `jobs` function to delete files and work on requests, if there is something to do. Its
   address and secret are in Supabase's vault, as `jobs_url` and `jobs_secret`. */
CREATE FUNCTION public.call_jobs() RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_url text := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'jobs_url');
  v_secret text := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'jobs_secret');
BEGIN
  IF NOT EXISTS (SELECT FROM public.file_deletions WHERE due_at <= now())
    AND NOT EXISTS (SELECT FROM public.data_requests WHERE status IN ('open', 'running')) THEN
    RETURN;
  END IF;
  IF v_url IS NULL OR v_secret IS NULL THEN
    RAISE EXCEPTION 'jobs_url and jobs_secret are not in the vault';
  END IF;
  PERFORM net.http_post(url := v_url || '/privacy', body := '{}'::jsonb, timeout_milliseconds := 150000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Jobs-Secret', v_secret));
END
$$;
SELECT cron.schedule('privacy', '*/5 * * * *', 'SELECT public.call_jobs()');
