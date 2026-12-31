-- Sign-in (FR-40). Supabase Auth proves who somebody is; these tables hold what Pehlook knows.

-- No passwords. The sign-in service would accept one, so it is thrown away before it is saved.
-- An empty one never matches.
CREATE FUNCTION public.refuse_password() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.encrypted_password := '';
  RETURN NEW;
END
$$;
CREATE TRIGGER pehlook_refuse_password
  BEFORE INSERT OR UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.refuse_password();

-- Pehlook's own rows, made only once the email address is proven, and following it when it changes.
CREATE FUNCTION public.follow_sign_in() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL OR NEW.email IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.users (id, email, display_name)
  VALUES (NEW.id, NEW.email, nullif(left(btrim(coalesce(
    NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name')), 60), ''))
  ON CONFLICT (id) DO UPDATE SET email = excluded.email, updated_at = now()
    WHERE users.status IN ('active', 'suspended') AND users.email::text IS DISTINCT FROM excluded.email::text;
  INSERT INTO public.user_profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER pehlook_follow_sign_in
  AFTER INSERT OR UPDATE OF email, email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.follow_sign_in();

-- Counts requests. Losing it in a crash costs nothing, so it is not written to the journal.
CREATE UNLOGGED TABLE rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  used integer NOT NULL DEFAULT 1
);
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

/* Counts one request. Returns 0 if it may go on, or the seconds to wait. */
CREATE FUNCTION public.take_turn(p_key text, p_limit integer, p_window interval) RETURNS integer
LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO public.rate_limits AS r (key) VALUES (p_key)
  ON CONFLICT (key) DO UPDATE SET
    used = CASE WHEN r.window_start <= now() - p_window THEN 1 ELSE r.used + 1 END,
    window_start = CASE WHEN r.window_start <= now() - p_window THEN now() ELSE r.window_start END
  RETURNING CASE WHEN r.used <= p_limit THEN 0
    ELSE greatest(1, ceil(extract(epoch FROM r.window_start + p_window - now())))::integer END
$$;

/* Who a valid token belongs to now. No row if that sign-in has ended, so signing out works at
   once and not when the token runs out. When a stolen renewal token is used again, the sign-in
   service revokes the whole family but keeps the session, so a session needs a live one. Newer
   sessions have a key in place of those rows. Every request of a person is counted here. */
CREATE FUNCTION public.signed_in(p_user uuid, p_session uuid)
RETURNS TABLE (status text, is_adult boolean, wait_seconds integer)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.status, u.adult_declared_at IS NOT NULL,
    public.take_turn('user:' || u.id, 120, interval '1 minute')
  FROM public.users u
  JOIN auth.sessions s ON s.user_id = u.id
  WHERE u.id = p_user AND s.id = p_session
    AND (s.not_after IS NULL OR s.not_after > now())
    AND (s.refresh_token_hmac_key IS NOT NULL OR EXISTS (
      SELECT FROM auth.refresh_tokens t WHERE t.session_id = s.id AND NOT t.revoked))
    AND u.status IN ('active', 'suspended')
$$;

/* Changes only what is named. Declaring to be an adult keeps its first date and can't be undone. */
CREATE FUNCTION public.save_me(p_user uuid, p_changes jsonb) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE public.users SET
    display_name = CASE WHEN p_changes ? 'displayName' THEN p_changes ->> 'displayName' ELSE display_name END,
    locale = coalesce(p_changes ->> 'locale', locale),
    adult_declared_at = CASE WHEN p_changes -> 'adult' = 'true'
      THEN coalesce(adult_declared_at, now()) ELSE adult_declared_at END,
    updated_at = now()
  WHERE id = p_user;
  UPDATE public.user_profiles SET
    height_mm = CASE WHEN p_changes -> 'profile' ? 'heightMm'
      THEN (p_changes -> 'profile' ->> 'heightMm')::integer ELSE height_mm END,
    household_size = CASE WHEN p_changes -> 'profile' ? 'householdSize'
      THEN (p_changes -> 'profile' ->> 'householdSize')::smallint ELSE household_size END,
    sizes = coalesce(p_changes -> 'profile' -> 'sizes', sizes),
    style_preferences = coalesce(p_changes -> 'profile' -> 'stylePreferences', style_preferences)
  WHERE user_id = p_user;
$$;

CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('rate-limits', '25 * * * *',
  $$DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 day'$$);
