import { createApiClient } from '@pehlook/api-client';
import { useQuery } from '@tanstack/react-query';
import { locale } from './text';

const api = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000',
  locale,
});

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      const { data } = await api.GET('/v1/health', { signal });
      if (!data) throw new Error('The service did not answer');
      return data;
    },
  });
}
