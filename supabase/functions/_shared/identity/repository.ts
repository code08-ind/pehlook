import { db } from '../db.ts';
import { ProblemError } from '../http.ts';
import type { Changes, Me } from './schemas.ts';

interface Row {
  id: string;
  email: string;
  display_name: string | null;
  locale: string;
  adult_declared_at: string | null;
  user_profiles: {
    height_mm: number | null;
    household_size: number | null;
    sizes: Me['profile']['sizes'];
    style_preferences: Me['profile']['stylePreferences'];
  };
}

export async function readMe(userId: string): Promise<Me> {
  const { data } = await db()
    .from('users')
    .select(
      'id, email, display_name, locale, adult_declared_at, user_profiles!inner(height_mm, household_size, sizes, style_preferences)',
    )
    .eq('id', userId)
    .single<Row>()
    .throwOnError();
  const { user_profiles: profile } = data;
  return {
    id: data.id,
    email: data.email,
    displayName: data.display_name,
    locale: data.locale,
    adult: data.adult_declared_at !== null,
    profile: {
      heightMm: profile.height_mm,
      householdSize: profile.household_size,
      sizes: profile.sizes,
      stylePreferences: profile.style_preferences,
    },
  };
}

export async function saveMe(userId: string, changes: Changes) {
  await db().rpc('save_me', { p_user: userId, p_changes: changes }).throwOnError();
}

/** As `countTurn`, for a request with a retry key: sending the same one again is not another try. */
export async function countNew(
  userId: string,
  key: string,
  action: string,
  limit: number,
  window: string,
) {
  const { data: repeat } = await db()
    .rpc('is_repeat', { p_user: userId, p_key: key })
    .throwOnError();
  if (!repeat) await countTurn(`${action}:${userId}`, limit, window);
}

/** Counts one action, such as an upload. Refuses it when there were too many. */
export async function countTurn(key: string, limit: number, window: string) {
  const { data: wait } = await db()
    .rpc('take_turn', { p_key: key, p_limit: limit, p_window: window })
    .throwOnError();
  if (wait > 0) throw new ProblemError('TOO_MANY_REQUESTS', wait);
}
