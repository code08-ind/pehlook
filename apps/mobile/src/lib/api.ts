import { createApi } from '@pehlook/shared';
import { useQuery } from '@tanstack/react-query';

const api = createApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:58321',
  key: process.env.EXPO_PUBLIC_SUPABASE_KEY,
});

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: ({ signal }) => api.health(signal) });
}
