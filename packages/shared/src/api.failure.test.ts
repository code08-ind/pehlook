import { afterEach, expect, test, vi } from 'vitest';
import { ApiError, createApi, TIME_LIMIT } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A server that accepts the call and never answers. */
const silent = () =>
  vi.stubGlobal(
    'fetch',
    (_url: string, { signal }: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        const stop = () => reject(new Error('stopped'));
        if (signal.aborted) stop();
        signal.addEventListener('abort', stop);
      }),
  );

const stub = (run: () => Promise<Response>) => {
  const fetch = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>(run);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

test('with no signal the call fails, so the screen can say so', async () => {
  stub(() => Promise.reject(new TypeError('Failed to fetch')));
  await expect(createApi({ url: 'http://x' }).health()).rejects.toThrow('Failed to fetch');
});

test('an error page that is not JSON still becomes a general error', async () => {
  stub(async () => new Response('<h1>Bad gateway</h1>', { status: 502 }));
  const error = await createApi({ url: 'http://x' })
    .health()
    .catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    status: 502,
    code: 'SERVER_ERROR',
    messageKey: 'errors.SERVER_ERROR',
  });
});

test('a good status with a broken body is an error, not an answer', async () => {
  stub(async () => new Response('<html>', { status: 200 }));
  await expect(createApi({ url: 'http://x' }).health()).rejects.toThrow();
});

test('a server that never answers is given up on', async () => {
  vi.useFakeTimers();
  silent();
  const call = expect(createApi({ url: 'http://x' }).health()).rejects.toThrow('stopped');
  await vi.advanceTimersByTimeAsync(TIME_LIMIT);
  await call;
  expect(vi.getTimerCount()).toBe(0);
});

test('the caller can stop the call, before or during it', async () => {
  silent();
  const stop = new AbortController();
  const during = createApi({ url: 'http://x' }).health(stop.signal);
  stop.abort();
  await expect(during).rejects.toThrow('stopped');
  await expect(createApi({ url: 'http://x' }).health(stop.signal)).rejects.toThrow('stopped');
});

test('no key means no key header', async () => {
  const fetch = stub(async () => new Response('{}'));
  await createApi({ url: 'http://x///', key: '' }).health();
  expect(fetch).toHaveBeenCalledWith('http://x/functions/v1/health', {
    signal: expect.any(AbortSignal),
    headers: {},
  });
});
