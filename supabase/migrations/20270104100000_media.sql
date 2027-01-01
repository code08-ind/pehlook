-- Private photo upload (FR-02). Files are in storage; these functions keep their rows right.
-- Another code the functions know: PH003, the same retry key was used for a different request.

/* Makes a photo that waits for its file. The same key and request give the same photo for 24 hours,
   so a phone that lost the answer can ask again. Both rows are saved together or not at all. */
CREATE FUNCTION public.start_upload(p_user uuid, p_key uuid, p_kind text, p_mime text, p_size bigint)
RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_hash bytea := sha256(convert_to(concat_ws(' ', p_kind, p_mime, p_size), 'UTF8'));
  v_saved public.idempotency_keys;
BEGIN
  DELETE FROM public.idempotency_keys
    WHERE user_id = p_user AND key = p_key AND expires_at <= now();
  INSERT INTO public.idempotency_keys
    (user_id, key, route, request_hash, response_status, response_body, expires_at)
    VALUES (p_user, p_key, 'POST /media', v_hash, 201, jsonb_build_object('id', v_id), now() + interval '24 hours')
    ON CONFLICT (user_id, key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT * INTO v_saved FROM public.idempotency_keys WHERE user_id = p_user AND key = p_key;
    IF v_saved.route <> 'POST /media' OR v_saved.request_hash <> v_hash THEN
      RAISE EXCEPTION 'this key was used for another request' USING ERRCODE = 'PH003';
    END IF;
    RETURN (v_saved.response_body ->> 'id')::uuid;
  END IF;
  INSERT INTO public.media_assets (id, owner_user_id, kind, storage_key, mime_type, byte_size, expires_at)
    VALUES (v_id, p_user, p_kind, 'new/' || v_id, p_mime, p_size, now() + interval '24 hours');
  RETURN v_id;
END
$$;

/* Points a waiting photo to its cleaned file. False if it waits no longer. Consent is asked for
   again, because it may have been withdrawn since the upload began. */
CREATE FUNCTION public.finish_upload(p_user uuid, p_id uuid, p_storage_key text, p_mime text,
  p_width integer, p_height integer, p_size bigint, p_sha256 bytea)
RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_kind text;
BEGIN
  SELECT kind INTO v_kind FROM public.media_assets
    WHERE id = p_id AND owner_user_id = p_user AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF v_kind IN ('person', 'space') THEN
    PERFORM public.require_consent(p_user, 'preview_processing');
  END IF;
  UPDATE public.media_assets SET status = 'ready', storage_key = p_storage_key, mime_type = p_mime,
    width_px = p_width, height_px = p_height, byte_size = p_size, sha256 = p_sha256,
    -- Photos of people are kept for 90 days after their last use.
    expires_at = CASE WHEN v_kind = 'person' THEN now() + interval '90 days' END
  WHERE id = p_id;
  RETURN true;
END
$$;
