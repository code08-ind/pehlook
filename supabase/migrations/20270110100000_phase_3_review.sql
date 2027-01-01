-- What the reviews at the end of phase 3 found. Each function below replaces an earlier one.
-- Everything locks in the same order, so that nothing waits for each other for ever:
-- consent, person, photo, preview, credit account.

/* Now also holds the person, and the photo of a space, while it starts. */
CREATE OR REPLACE FUNCTION public.start_preview(p_user uuid, p_key uuid, p_request jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_kind text := p_request ->> 'kind';
  v_subject uuid := (p_request ->> 'subjectMediaId')::uuid;
  v_space uuid := (p_request ->> 'spaceId')::uuid;
  v_items jsonb := p_request -> 'items';
  v_saved uuid;
BEGIN
  -- Somebody who asks to delete the account waits for this, or this waits and is refused.
  PERFORM FROM public.users WHERE id = p_user AND status = 'active' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the account is not active' USING ERRCODE = 'PH002';
  END IF;
  v_saved := public.claim_key(p_user, p_key, 'POST /previews', p_request, v_id);
  IF v_saved IS NOT NULL THEN
    RETURN v_saved;
  END IF;
  IF (SELECT value = 'true' FROM public.app_settings WHERE key = 'previews_paused') THEN
    RAISE EXCEPTION 'previews are paused' USING ERRCODE = 'PH005';
  END IF;
  PERFORM public.require_consent(p_user, 'preview_processing');

  IF v_subject IS NOT NULL THEN
    -- Photos of people are kept for 90 days after their last use, and this is one.
    UPDATE public.media_assets
      SET expires_at = CASE WHEN kind = 'person' THEN now() + interval '90 days' ELSE expires_at END
      WHERE id = v_subject AND owner_user_id = p_user AND status = 'ready'
        AND kind = CASE WHEN v_kind = 'redesign' THEN 'product' ELSE 'person' END
        AND (expires_at IS NULL OR expires_at > now());
    IF NOT FOUND THEN
      RAISE EXCEPTION 'the photo is not there' USING ERRCODE = 'PH004';
    END IF;
  END IF;
  IF v_space IS NOT NULL THEN
    PERFORM FROM public.spaces WHERE id = v_space AND user_id = p_user AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'the space is not there' USING ERRCODE = 'PH004';
    END IF;
    -- Held until the preview is saved, so that deleting the photo sees it.
    PERFORM FROM public.spaces s JOIN public.media_assets m ON m.id = s.photo_media_id
      WHERE s.id = v_space AND m.status = 'ready' FOR SHARE OF m;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'the space has no photo' USING ERRCODE = 'PH002';
    END IF;
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(v_items) i
      JOIN public.product_variants v ON v.id = (i ->> 'variantId')::uuid
      JOIN public.products p ON p.id = v.product_id
      WHERE p.visibility = 'public' OR (p.visibility = 'private' AND p.created_by_user_id = p_user))
    <> jsonb_array_length(v_items) THEN
    RAISE EXCEPTION 'an item is not there' USING ERRCODE = 'PH004';
  END IF;
  IF v_kind IN ('surface', 'redesign') AND EXISTS (
    SELECT FROM jsonb_array_elements(v_items) i
    JOIN public.product_variants v ON v.id = (i ->> 'variantId')::uuid
    JOIN public.products p ON p.id = v.product_id
    WHERE p.product_group::text <> CASE v_kind WHEN 'surface' THEN 'surface' ELSE 'jewellery' END) THEN
    RAISE EXCEPTION 'an item of another group' USING ERRCODE = 'PH006';
  END IF;

  INSERT INTO public.previews (id, user_id, kind, subject_media_id, space_id, options)
    VALUES (v_id, p_user, v_kind, v_subject, v_space, coalesce(p_request -> 'options', '{}'));
  INSERT INTO public.preview_items (preview_id, position, variant_id, placement)
    SELECT v_id, n - 1, (i ->> 'variantId')::uuid, coalesce(i -> 'placement', '{}')
    FROM jsonb_array_elements(v_items) WITH ORDINALITY AS t(i, n);
  PERFORM pgmq.send(public.take_credit(p_user, v_id, p_request ->> 'sponsorTag'),
    jsonb_build_object('previewId', v_id));
  RETURN v_id;
END
$$;

/* Now holds the photo before it looks for the previews made from it. */
CREATE OR REPLACE FUNCTION public.delete_photo(p_user uuid, p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_photo public.media_assets;
  v_previews uuid[];
  v_keys text[];
BEGIN
  -- Not FOR UPDATE: a worker that ends a preview looks at this row again, and would wait for us.
  SELECT * INTO v_photo FROM public.media_assets WHERE id = p_id AND owner_user_id = p_user FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
  END IF;
  -- Only now: a preview that was being started has been saved, and no other can start.
  v_previews := public.previews_of_photo(p_user, p_id);
  v_keys := public.remove_previews(v_previews);
  UPDATE public.media_assets SET status = 'deleted', deleted_at = now() WHERE id = p_id AND status <> 'deleted';
  RETURN jsonb_build_object('previews', cardinality(v_previews),
    'files', to_jsonb(v_keys || v_photo.storage_key || ('new/' || p_id)));
END
$$;

/* FOR NO KEY UPDATE: a worker may still save a row that names this person. */
CREATE OR REPLACE FUNCTION public.ask_data_request(p_user uuid, p_key uuid, p_kind text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_saved uuid;
BEGIN
  PERFORM FROM public.users WHERE id = p_user FOR NO KEY UPDATE;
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

/* An export that is given up no longer keeps the files that were made. */
CREATE OR REPLACE FUNCTION public.take_data_request() RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_request public.data_requests;
BEGIN
  WITH given_up AS (
    UPDATE public.data_requests SET status = 'failed', completed_at = now()
    WHERE kind = 'export' AND status = 'running' AND tries >= 5 AND taken_until <= now() RETURNING id)
  DELETE FROM public.export_parts WHERE request_id IN (SELECT id FROM given_up);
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

/* Refuses a file when one of its photos is gone. */
CREATE OR REPLACE FUNCTION public.finish_export_part(p_part uuid, p_key text, p_size bigint) RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_request uuid;
  v_ids uuid[];
BEGIN
  SELECT request_id, media_ids INTO v_request, v_ids FROM public.export_parts WHERE id = p_part;
  -- A photo may have been deleted just while the parts were divided. Then it starts again.
  PERFORM FROM public.media_assets WHERE id = ANY (v_ids) ORDER BY id FOR SHARE;
  IF (SELECT count(*) FROM public.media_assets WHERE id = ANY (v_ids) AND status = 'ready') < cardinality(v_ids) THEN
    DELETE FROM public.export_parts WHERE request_id = v_request;
    RETURN false;
  END IF;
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

/* Also ends the other requests, and lets workers finish, as above. */
CREATE OR REPLACE FUNCTION public.erase_user(p_request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user public.users;
  v_table record;
BEGIN
  SELECT u.* INTO v_user FROM public.users u JOIN public.data_requests r ON r.user_id = u.id
    WHERE r.id = p_request AND r.kind = 'delete_account' AND r.status = 'running'
      AND u.status = 'deletion_pending' FOR NO KEY UPDATE OF u;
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
  UPDATE public.data_requests SET status = 'failed', completed_at = now()
    WHERE user_id = v_user.id AND id <> p_request AND status IN ('open', 'running');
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

/* The offer of the latest scan in a shop, also when a barcode was scanned after it. */
CREATE OR REPLACE FUNCTION public.put_list_item(p_user uuid, p_list uuid, p_variant uuid, p_item jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_old public.list_items;
  v_offer uuid := (p_item ->> 'offerId')::uuid;
  v_preview uuid := (p_item ->> 'previewId')::uuid;
  v_state text;
BEGIN
  PERFORM FROM public.lists WHERE id = p_list AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the list is not there' USING ERRCODE = 'PH004';
  END IF;
  PERFORM FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
    WHERE v.id = p_variant AND (p.visibility = 'public'
      OR (p.visibility = 'private' AND p.created_by_user_id = p_user));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the item is not there' USING ERRCODE = 'PH004';
  END IF;
  IF v_offer IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.offers WHERE id = v_offer AND variant_id = p_variant AND archived_at IS NULL)
    OR v_preview IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.previews WHERE id = v_preview AND user_id = p_user AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'the offer or preview is not there' USING ERRCODE = 'PH004';
  END IF;

  SELECT * INTO v_old FROM public.list_items WHERE list_id = p_list AND variant_id = p_variant;
  IF v_old.id IS NULL THEN
    IF (SELECT count(*) FROM public.list_items WHERE list_id = p_list) >= 100 THEN
      RAISE EXCEPTION 'the list is full' USING ERRCODE = 'PH002';
    END IF;
    INSERT INTO public.list_items (list_id, variant_id, offer_id) VALUES (p_list, p_variant,
      (SELECT offer_id FROM public.scans WHERE user_id = p_user AND variant_id = p_variant
        AND status = 'confirmed' AND offer_id IS NOT NULL ORDER BY scanned_at DESC LIMIT 1))
      RETURNING * INTO v_old;
  END IF;
  v_state := coalesce(p_item ->> 'state', v_old.state);
  UPDATE public.list_items SET
    offer_id = CASE WHEN p_item ? 'offerId' THEN v_offer ELSE offer_id END,
    preview_id = CASE WHEN p_item ? 'previewId' THEN v_preview ELSE preview_id END,
    section = CASE WHEN p_item ? 'section' THEN p_item ->> 'section' ELSE section END,
    state = v_state,
    bought_at = CASE WHEN v_state = 'bought' THEN coalesce(bought_at, now()) END
  WHERE id = v_old.id;
END
$$;

/* A photo that nothing shows can't be found or deleted by anyone, so it goes too. Returns its files.
   It finds the places by their link to `media_assets`, so that a new one can't be forgotten. */
CREATE FUNCTION public.drop_unused_photo(p_user uuid, p_id uuid) RETURNS text[]
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_place record;
  v_used boolean;
BEGIN
  -- Of two things that go at once, the second sees that the first is gone.
  PERFORM FROM public.media_assets WHERE id = p_id AND owner_user_id = p_user AND status <> 'deleted' FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN ARRAY[]::text[];
  END IF;
  FOR v_place IN
    SELECT c.conrelid::regclass AS name, a.attname AS field FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.media_assets'::regclass
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT FROM %s WHERE %I = $1)', v_place.name, v_place.field) INTO v_used USING p_id;
    IF v_used THEN
      RETURN ARRAY[]::text[];
    END IF;
  END LOOP;
  RETURN ARRAY(SELECT jsonb_array_elements_text(public.delete_photo(p_user, p_id) -> 'files'));
END
$$;

CREATE FUNCTION public.delete_owned_item(p_user uuid, p_id uuid) RETURNS text[]
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_old public.owned_items;
  v_files text[] := ARRAY[]::text[];
  v_media uuid;
BEGIN
  SELECT * INTO v_old FROM public.owned_items
    WHERE id = p_id AND user_id = p_user AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
  END IF;
  UPDATE public.owned_items SET deleted_at = now(), photo_media_id = NULL, bill_media_id = NULL WHERE id = p_id;
  FOR v_media IN SELECT DISTINCT m FROM unnest(ARRAY[v_old.photo_media_id, v_old.bill_media_id]) m
    WHERE m IS NOT NULL ORDER BY m
  LOOP
    v_files := v_files || public.drop_unused_photo(p_user, v_media);
  END LOOP;
  RETURN v_files;
END
$$;

CREATE FUNCTION public.delete_scan(p_user uuid, p_id uuid) RETURNS text[]
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_media uuid;
BEGIN
  DELETE FROM public.scans WHERE id = p_id AND user_id = p_user RETURNING media_id INTO v_media;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not there' USING ERRCODE = 'PH004';
  END IF;
  RETURN coalesce(public.drop_unused_photo(p_user, v_media), ARRAY[]::text[]);
END
$$;

/* A worker asks this before it shows a photo to anyone, even to check it. */
CREATE FUNCTION public.check_preview(p_id uuid, p_run uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.require_consent((SELECT user_id FROM public.previews WHERE id = p_id), 'preview_processing');
  PERFORM public.continue_preview(p_id, p_run, 'checking_input');
END
$$;

/* Whether this key was used in the last 24 hours. A repeat is not counted as another try. */
CREATE FUNCTION public.is_repeat(p_user uuid, p_key uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.idempotency_keys WHERE user_id = p_user AND key = p_key AND expires_at > now())
$$;

-- So that the jobs function can ask for its own next call, when there is more than one call can do.
-- It reads the vault with the rights of its owner.
ALTER FUNCTION public.call_jobs() SECURITY DEFINER;

-- Exports that were given up before this, and requests of people who are gone.
DELETE FROM public.export_parts WHERE request_id IN (SELECT id FROM public.data_requests WHERE status = 'failed');
UPDATE public.data_requests r SET status = 'failed', completed_at = now() FROM public.users u
  WHERE u.id = r.user_id AND u.status = 'deleted' AND r.status IN ('open', 'running');
