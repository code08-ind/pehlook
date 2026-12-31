-- Consent (FR-40). Each purpose is asked for on its own and can be withdrawn. The rules are here,
-- not only in the functions, so nothing can use a photo without a live consent.
-- Codes the functions know: PH001 consent is missing, PH002 not allowed in this state.

/* Stops here without a live consent. The lock makes a withdrawal wait for what has just begun,
   so that it sees it and cancels it too. */
CREATE FUNCTION public.require_consent(p_user uuid, p_purpose text) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM FROM public.consents
    WHERE user_id = p_user AND purpose = p_purpose AND withdrawn_at IS NULL
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'consent is missing' USING ERRCODE = 'PH001';
  END IF;
END
$$;

/* Agreeing again to the same text changes nothing. Agreeing to a newer text keeps both records. */
CREATE FUNCTION public.give_consent(p_user uuid, p_purpose text, p_version text) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  -- One at a time for each person, so two taps can't collide.
  PERFORM FROM public.users WHERE id = p_user FOR UPDATE;
  UPDATE public.consents SET withdrawn_at = now()
    WHERE user_id = p_user AND purpose = p_purpose AND withdrawn_at IS NULL
      AND policy_version <> p_version;
  INSERT INTO public.consents (user_id, purpose, policy_version) VALUES (p_user, p_purpose, p_version)
    ON CONFLICT (user_id, purpose) WHERE withdrawn_at IS NULL DO NOTHING;
END
$$;

/* Ends a consent and what was still using it. */
CREATE FUNCTION public.withdraw_consent(p_user uuid, p_purpose text) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  UPDATE public.consents SET withdrawn_at = now()
    WHERE user_id = p_user AND purpose = p_purpose AND withdrawn_at IS NULL;
  IF p_purpose = 'preview_processing' THEN
    UPDATE public.previews SET status = 'cancelled', completed_at = now()
      WHERE user_id = p_user
        AND status IN ('queued', 'checking_input', 'generating', 'checking_output');
  END IF;
END
$$;

/* Photos of people and homes, and every preview. */
CREATE FUNCTION public.photo_needs_consent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.require_consent(NEW.owner_user_id, 'preview_processing');
  RETURN NEW;
END
$$;
CREATE TRIGGER photo_needs_consent BEFORE INSERT ON media_assets
  FOR EACH ROW WHEN (NEW.owner_user_id IS NOT NULL AND NEW.kind IN ('person', 'space'))
  EXECUTE FUNCTION photo_needs_consent();

CREATE FUNCTION public.preview_needs_consent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.require_consent(NEW.user_id, 'preview_processing');
  RETURN NEW;
END
$$;
CREATE TRIGGER preview_needs_consent BEFORE INSERT ON previews
  FOR EACH ROW EXECUTE FUNCTION preview_needs_consent();

/* A worker saves each try before it sends a photo to an AI provider, so this is the last gate. */
CREATE FUNCTION public.attempt_needs_consent() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  preview public.previews;
BEGIN
  SELECT * INTO preview FROM public.previews WHERE id = NEW.preview_id;
  PERFORM public.require_consent(preview.user_id, 'preview_processing');
  -- Read again: a withdrawal may have finished while this waited.
  PERFORM FROM public.previews WHERE id = NEW.preview_id
    AND status IN ('queued', 'checking_input', 'generating', 'checking_output');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the preview has ended' USING ERRCODE = 'PH002';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER attempt_needs_consent BEFORE INSERT ON preview_attempts
  FOR EACH ROW EXECUTE FUNCTION attempt_needs_consent();

/* A worker that finishes late can't bring a cancelled preview back. */
CREATE FUNCTION public.ended_preview_stays() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'the preview has ended' USING ERRCODE = 'PH002';
END
$$;
CREATE TRIGGER ended_preview_stays BEFORE UPDATE OF status ON previews
  FOR EACH ROW WHEN (OLD.status IN ('ready', 'declined', 'failed', 'cancelled')
    AND NEW.status <> OLD.status)
  EXECUTE FUNCTION ended_preview_stays();
