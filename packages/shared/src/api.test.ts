import { afterEach, expect, test, vi } from 'vitest';
import { ApiError, createApi } from './api';

afterEach(() => vi.unstubAllGlobals());

const answer = (body: unknown, status = 200) => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

test('calls the function with the key', async () => {
  const fetch = answer({ status: 'ok', time: '2026-12-30T00:00:00Z' });
  await createApi({ url: 'http://x/', key: 'k' }).health();
  expect(fetch).toHaveBeenCalledWith('http://x/functions/v1/health', {
    signal: expect.any(AbortSignal),
    headers: { apikey: 'k' },
  });
});

test('a problem becomes an error with words to show', async () => {
  answer({ code: 'NOT_FOUND', requestId: 'r1' }, 404);
  const error = await createApi({ url: 'http://x' })
    .health()
    .catch((e: unknown) => e as ApiError);
  expect(error).toMatchObject({ status: 404, requestId: 'r1', messageKey: 'errors.NOT_FOUND' });
  expect(new ApiError(418, 'SOMETHING_NEW').messageKey).toBe('errors.SERVER_ERROR');
});
