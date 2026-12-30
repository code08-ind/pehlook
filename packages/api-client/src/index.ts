import createClient from 'openapi-fetch';
import type { components, paths } from './schema.js';

export type Health = components['schemas']['HealthDto'];
export type Problem = components['schemas']['ProblemDto'];

export function createApiClient({ baseUrl, locale }: { baseUrl: string; locale: string }) {
  return createClient<paths>({ baseUrl, headers: { 'Accept-Language': locale } });
}
export type ApiClient = ReturnType<typeof createApiClient>;
