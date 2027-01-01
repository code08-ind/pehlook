-- Credits (FR-42). Five free previews each month, and paid ones that never expire.
-- Another code the functions know: PH007, no previews are left.

-- The month whose free previews are in free_balance, in India. Only for people: shops have periods.
ALTER TABLE credit_accounts ADD COLUMN free_month date;

/* An entry is the only way to change a balance, so the two always agree. Both balances stop at zero. */
CREATE FUNCTION public.apply_credit_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  UPDATE public.credit_accounts SET
    free_balance = free_balance + CASE WHEN NEW.bucket = 'free' THEN NEW.change ELSE 0 END,
    paid_balance = paid_balance + CASE WHEN NEW.bucket = 'paid' THEN NEW.change ELSE 0 END
  WHERE id = NEW.account_id;
  RETURN NULL;
END
$$;
CREATE TRIGGER apply_credit_entry AFTER INSERT ON credit_entries
  FOR EACH ROW EXECUTE FUNCTION apply_credit_entry();

/* Entries are history. Only the link to a deleted preview may be emptied. */
CREATE FUNCTION public.credit_entry_stays() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'credit entries are never changed' USING ERRCODE = 'PH002';
END
$$;
CREATE TRIGGER credit_entry_stays BEFORE UPDATE ON credit_entries
  FOR EACH ROW WHEN ((OLD.account_id, OLD.change, OLD.bucket, OLD.reason, OLD.created_at)
    IS DISTINCT FROM (NEW.account_id, NEW.change, NEW.bucket, NEW.reason, NEW.created_at))
  EXECUTE FUNCTION credit_entry_stays();

/* A person's account, locked until the transaction ends. Made the first time, and the first time in
   each month its free previews start again. So no job has to touch every account at midnight. */
CREATE FUNCTION public.open_account(p_user uuid) RETURNS public.credit_accounts
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_account public.credit_accounts;
  v_month date := date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata');
  v_free integer := coalesce(
    (SELECT (value #>> '{}')::integer FROM public.app_settings WHERE key = 'free_previews_per_month'), 5);
BEGIN
  INSERT INTO public.credit_accounts (user_id) VALUES (p_user) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v_account FROM public.credit_accounts WHERE user_id = p_user FOR UPDATE;
  IF v_account.free_month IS NULL OR v_account.free_month < v_month THEN
    IF v_account.free_balance > 0 THEN
      INSERT INTO public.credit_entries (account_id, change, bucket, reason, created_at)
        VALUES (v_account.id, -v_account.free_balance, 'free', 'expiry', clock_timestamp());
    END IF;
    IF v_free > 0 THEN
      INSERT INTO public.credit_entries (account_id, change, bucket, reason, external_reference, created_at)
        VALUES (v_account.id, v_free, 'free', 'monthly_free',
          'free:' || v_account.id || ':' || to_char(v_month, 'YYYY-MM'), clock_timestamp());
    END IF;
    UPDATE public.credit_accounts SET free_month = v_month WHERE id = v_account.id RETURNING * INTO v_account;
  END IF;
  RETURN v_account;
END
$$;

/* What a person has left. */
CREATE FUNCTION public.read_credits(p_user uuid) RETURNS jsonb
LANGUAGE sql SET search_path = '' AS $$
  SELECT jsonb_build_object('accountId', a.id, 'freeLeft', a.free_balance, 'paidLeft', a.paid_balance,
    'freeResetsAt', (a.free_month + interval '1 month') AT TIME ZONE 'Asia/Kolkata')
  FROM public.open_account(p_user) a
$$;

/* Pays for a new preview: the shop whose tag was used, if its plan has previews left, or else the
   person, free ones first. Returns the queue: what is paid for is made first. */
CREATE FUNCTION public.take_credit(p_user uuid, p_preview uuid, p_tag text) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_account public.credit_accounts;
  v_bucket text;
BEGIN
  IF p_tag IS NOT NULL THEN
    SELECT a.* INTO v_account
    FROM public.qr_tags t
    JOIN public.offers o ON o.id = t.offer_id AND o.archived_at IS NULL
    JOIN public.shops s ON s.id = o.shop_id AND s.status = 'verified'
    JOIN public.credit_accounts a ON a.shop_id = s.id AND a.free_balance > 0
    WHERE t.code = p_tag AND t.disabled_at IS NULL
      -- Only for a preview of the item on the tag.
      AND o.variant_id IN (SELECT variant_id FROM public.preview_items WHERE preview_id = p_preview)
      AND EXISTS (SELECT FROM public.shop_subscriptions b WHERE b.shop_id = s.id
        AND b.status IN ('trial', 'active') AND now() >= b.period_start AND now() < b.period_end)
    FOR UPDATE OF a;
    IF FOUND THEN
      INSERT INTO public.credit_entries (account_id, change, bucket, reason, preview_id, created_at)
        VALUES (v_account.id, -1, 'free', 'preview_reserve', p_preview, clock_timestamp());
      UPDATE public.previews SET sponsor_shop_id = v_account.shop_id WHERE id = p_preview;
      RETURN 'preview_paid';
    END IF;
  END IF;

  v_account := public.open_account(p_user);
  v_bucket := CASE WHEN v_account.free_balance > 0 THEN 'free' WHEN v_account.paid_balance > 0 THEN 'paid' END;
  IF v_bucket IS NULL THEN
    RAISE EXCEPTION 'no previews are left' USING ERRCODE = 'PH007';
  END IF;
  INSERT INTO public.credit_entries (account_id, change, bucket, reason, preview_id, created_at)
    VALUES (v_account.id, -1, v_bucket, 'preview_reserve', p_preview, clock_timestamp());
  RETURN 'preview_' || v_bucket;
END
$$;

/* A preview that ends without a picture costs nothing, however it ended. The credit goes back to
   where it came from. A free one from last month counts for this month. */
CREATE FUNCTION public.return_credit() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_taken record;
BEGIN
  SELECT e.account_id, e.bucket, a.user_id INTO v_taken
    FROM public.credit_entries e JOIN public.credit_accounts a ON a.id = e.account_id
    WHERE e.preview_id = NEW.id AND e.reason = 'preview_reserve';
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF v_taken.user_id IS NOT NULL THEN
    -- First the new month, or the old one's end would take this credit away with it.
    PERFORM public.open_account(v_taken.user_id);
  END IF;
  INSERT INTO public.credit_entries (account_id, change, bucket, reason, preview_id, created_at)
    VALUES (v_taken.account_id, 1, v_taken.bucket, 'preview_return', NEW.id, clock_timestamp());
  RETURN NULL;
END
$$;
CREATE TRIGGER return_credit AFTER UPDATE OF status ON previews
  FOR EACH ROW WHEN (OLD.status <> NEW.status AND NEW.status IN ('declined', 'failed', 'cancelled'))
  EXECUTE FUNCTION return_credit();

/* As before, and now it takes a credit and chooses the queue by who pays. */
CREATE OR REPLACE FUNCTION public.start_preview(p_user uuid, p_key uuid, p_request jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_kind text := p_request ->> 'kind';
  v_subject uuid := (p_request ->> 'subjectMediaId')::uuid;
  v_space uuid := (p_request ->> 'spaceId')::uuid;
  v_items jsonb := p_request -> 'items';
  v_saved uuid := public.claim_key(p_user, p_key, 'POST /previews', p_request, v_id);
BEGIN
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
    PERFORM FROM public.spaces s JOIN public.media_assets m ON m.id = s.photo_media_id
      WHERE s.id = v_space AND m.status = 'ready';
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

/* Accounts whose balances are not the sum of their entries. There should never be one. */
CREATE FUNCTION public.credit_mismatches() RETURNS TABLE (account_id uuid, free_off bigint, paid_off bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT a.id, a.free_balance - coalesce(sum(e.change) FILTER (WHERE e.bucket = 'free'), 0),
    a.paid_balance - coalesce(sum(e.change) FILTER (WHERE e.bucket = 'paid'), 0)
  FROM public.credit_accounts a LEFT JOIN public.credit_entries e ON e.account_id = a.id
  GROUP BY a.id
  HAVING a.free_balance <> coalesce(sum(e.change) FILTER (WHERE e.bucket = 'free'), 0)
    OR a.paid_balance <> coalesce(sum(e.change) FILTER (WHERE e.bucket = 'paid'), 0)
$$;
-- Every night at 02:10 in India. Alerts watch for this action, from P1-07.
SELECT cron.schedule('credit-balances', '40 20 * * *', $$
  INSERT INTO public.audit_events (actor_type, action, target_type, target_id, details)
  SELECT 'system', 'credits.mismatch', 'credit_account', account_id,
    jsonb_build_object('free', free_off, 'paid', paid_off) FROM public.credit_mismatches()$$);
