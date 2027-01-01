-- Queues and the preview job flow (FR-03). The steps are here, so that any worker, in any language,
-- follows the same rules: a crash repeats nothing that was paid for, and nobody else's work is undone.
-- More codes the functions know: PH005 previews are paused, PH006 something in the request is wrong.

CREATE EXTENSION IF NOT EXISTS pgmq;
SELECT pgmq.create('preview_paid');
SELECT pgmq.create('preview_free');

-- Who works on a preview now. Each delivery has its own key, and an older one is refused.
ALTER TABLE previews ADD COLUMN run_key uuid, ADD COLUMN job_queue text, ADD COLUMN job_message bigint;

/* Checks everything a preview needs, saves it and queues its job, all together or not at all.
   Credits are taken here too, from P3-07. */
CREATE FUNCTION public.start_preview(p_user uuid, p_key uuid, p_request jsonb) RETURNS uuid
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
  PERFORM pgmq.send('preview_free', jsonb_build_object('previewId', v_id));
  RETURN v_id;
END
$$;

/* Gives a worker the next job, paid ones first, and hides it from others for 3 minutes. A worker
   that goes silent for that long has crashed, and the job comes back with what was done so far. */
CREATE FUNCTION public.take_preview_job() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_queue text;
  v_message record;
  v_preview public.previews;
BEGIN
  FOREACH v_queue IN ARRAY ARRAY['preview_paid', 'preview_free'] LOOP
    LOOP
      SELECT * INTO v_message FROM pgmq.read(v_queue, 180, 1);
      EXIT WHEN NOT FOUND;
      UPDATE public.previews SET run_key = gen_random_uuid(), job_queue = v_queue,
        job_message = v_message.msg_id,
        status = CASE WHEN status = 'queued' THEN 'checking_input' ELSE status END
      WHERE id = (v_message.message ->> 'previewId')::uuid
        AND status IN ('queued', 'checking_input', 'generating', 'checking_output')
      RETURNING * INTO v_preview;
      -- Cancelled, finished or deleted meanwhile.
      IF NOT FOUND THEN
        PERFORM pgmq.delete(v_queue, v_message.msg_id);
        CONTINUE;
      END IF;
      -- Something in this job breaks every worker. It is put aside for a person to look at.
      IF v_message.read_ct > 5 THEN
        UPDATE public.previews SET status = 'failed', completed_at = now() WHERE id = v_preview.id;
        PERFORM pgmq.archive(v_queue, v_message.msg_id);
        CONTINUE;
      END IF;
      RETURN jsonb_build_object(
        'id', v_preview.id, 'runKey', v_preview.run_key, 'kind', v_preview.kind,
        'options', v_preview.options,
        'photoKey', (SELECT m.storage_key FROM public.media_assets m WHERE m.status = 'ready' AND m.id =
          coalesce(v_preview.subject_media_id,
            (SELECT s.photo_media_id FROM public.spaces s WHERE s.id = v_preview.space_id))),
        'items', (SELECT jsonb_agg(jsonb_build_object(
            'variantId', i.variant_id, 'name', p.name, 'group', p.product_group, 'placement', i.placement,
            'photoKeys', (SELECT coalesce(jsonb_agg(m.storage_key ORDER BY pm.position), '[]')
              FROM public.product_media pm JOIN public.media_assets m ON m.id = pm.media_id
              WHERE pm.product_id = p.id AND m.status = 'ready'
                AND (pm.variant_id IS NULL OR pm.variant_id = i.variant_id))) ORDER BY i.position)
          FROM public.preview_items i JOIN public.product_variants v ON v.id = i.variant_id
          JOIN public.products p ON p.id = v.product_id WHERE i.preview_id = v_preview.id),
        'attempts', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'passed', a.passed)
            ORDER BY a.attempt_number), '[]')
          FROM public.preview_attempts a WHERE a.preview_id = v_preview.id));
    END LOOP;
  END LOOP;
  RETURN NULL;
END
$$;

/* Every step of a worker begins here: it must still own the job, and gets 3 more minutes. */
CREATE FUNCTION public.continue_preview(p_id uuid, p_run uuid, p_status public.preview_status) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_preview public.previews;
BEGIN
  UPDATE public.previews SET status = p_status WHERE id = p_id AND run_key = p_run
    AND status IN ('checking_input', 'generating', 'checking_output')
    RETURNING * INTO v_preview;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'another worker has this job, or it has ended' USING ERRCODE = 'PH002';
  END IF;
  PERFORM pgmq.set_vt(v_preview.job_queue, v_preview.job_message, 180);
END
$$;

/* Saves a try before any picture is asked for, so that it counts even if the worker dies. Its ID is
   also the name of its picture. NULL when all three are used. */
CREATE FUNCTION public.begin_attempt(p_id uuid, p_run uuid, p_method text, p_provider text, p_model text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_used integer;
  v_attempt uuid;
BEGIN
  -- First, in the same order as a withdrawal, so the two never wait for each other.
  PERFORM public.require_consent((SELECT user_id FROM public.previews WHERE id = p_id), 'preview_processing');
  PERFORM public.continue_preview(p_id, p_run, 'generating');
  SELECT count(*) INTO v_used FROM public.preview_attempts WHERE preview_id = p_id;
  IF v_used >= 3 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.preview_attempts (preview_id, attempt_number, method, provider, model)
    VALUES (p_id, v_used + 1, p_method, p_provider, p_model) RETURNING id INTO v_attempt;
  RETURN v_attempt;
END
$$;

/* Saves what the accuracy checks said about a try. */
CREATE FUNCTION public.judge_attempt(p_id uuid, p_run uuid, p_attempt uuid, p_passed boolean,
  p_scores jsonb, p_cost bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.continue_preview(p_id, p_run, 'checking_output');
  UPDATE public.preview_attempts SET passed = p_passed, scores = p_scores, cost_micro_usd = p_cost,
    latency_ms = extract(epoch FROM now() - created_at) * 1000
    WHERE id = p_attempt AND preview_id = p_id;
END
$$;

/* Shows the picture of a try that passed, and ends the job. */
CREATE FUNCTION public.finish_preview(p_id uuid, p_run uuid, p_attempt uuid, p_picture jsonb,
  p_guesses jsonb, p_rules text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_preview public.previews;
  v_media uuid;
BEGIN
  PERFORM public.continue_preview(p_id, p_run, 'checking_output');
  PERFORM FROM public.preview_attempts WHERE id = p_attempt AND preview_id = p_id AND passed;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'this try did not pass' USING ERRCODE = 'PH002';
  END IF;
  SELECT * INTO v_preview FROM public.previews WHERE id = p_id;
  INSERT INTO public.media_assets
    (owner_user_id, kind, storage_key, mime_type, width_px, height_px, byte_size, status)
    VALUES (v_preview.user_id, 'generated', 'made/' || p_attempt, p_picture ->> 'mimeType',
      (p_picture ->> 'width')::integer, (p_picture ->> 'height')::integer,
      (p_picture ->> 'byteSize')::bigint, 'ready')
    RETURNING id INTO v_media;
  UPDATE public.previews SET status = 'ready', completed_at = now(), result_media_id = v_media,
    guesses = p_guesses, quality_rules_version = p_rules WHERE id = p_id;
  PERFORM pgmq.delete(v_preview.job_queue, v_preview.job_message);
END
$$;

/* Ends a job without a picture: declined if we chose not to show one, failed if something broke. */
CREATE FUNCTION public.end_preview(p_id uuid, p_run uuid, p_status public.preview_status, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_preview public.previews;
BEGIN
  IF p_status NOT IN ('declined', 'failed') THEN
    RAISE EXCEPTION 'not an end' USING ERRCODE = 'PH006';
  END IF;
  PERFORM public.continue_preview(p_id, p_run, 'checking_output');
  UPDATE public.previews SET status = p_status, decline_reason = p_reason, completed_at = now()
    WHERE id = p_id RETURNING * INTO v_preview;
  PERFORM pgmq.delete(v_preview.job_queue, v_preview.job_message);
END
$$;
