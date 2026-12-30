import { createApi } from '@pehlook/shared';

export const api = createApi({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:58321',
  key: process.env.NEXT_PUBLIC_SUPABASE_KEY,
});
