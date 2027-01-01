import { createClient } from '@supabase/supabase-js';

export function setting(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * The database and the sign-in service, with full rights: nothing here checks who is asking.
 * Every query for somebody's data must name their ID.
 */
const make = () =>
  createClient(setting('SUPABASE_URL'), setting('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
let client: ReturnType<typeof make> | undefined;
export const db = () => (client ??= make());
