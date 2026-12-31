import { messages, type MessageKey } from './i18n';

/** What a function sends when something goes wrong. The app shows its own words for `code`. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  requestId: string;
}

export interface Health {
  status: 'ok';
  time: string;
}

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly status: number,
    readonly code: string,
    readonly requestId?: string,
  ) {
    super(code);
  }

  /** The message to show, or a general one for a code this version doesn't know. */
  get messageKey(): MessageKey {
    const key = `errors.${this.code}`;
    return key in messages.en ? (key as MessageKey) : 'errors.SERVER_ERROR';
  }
}

export interface ApiOptions {
  /** The Supabase address, such as http://127.0.0.1:58321 */
  url: string;
  /** Supabase's publishable key. Safe inside the app. */
  key?: string | undefined;
}

/** Phones never give up on a silent server by themselves, so every call has a limit. */
export const TIME_LIMIT = 5000;

/** Calls the Supabase functions. Works the same on the phone and the website. */
export function createApi({ url, key }: ApiOptions) {
  const base = `${url.replace(/\/+$/, '')}/functions/v1`;

  async function get<T>(name: string, signal?: AbortSignal): Promise<T> {
    // Phones don't have AbortSignal.any or AbortSignal.timeout.
    const stop = new AbortController();
    const abort = () => stop.abort();
    const timer = setTimeout(abort, TIME_LIMIT);
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort);
    try {
      const res = await fetch(`${base}/${name}`, {
        signal: stop.signal,
        headers: key ? { apikey: key } : {},
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as Partial<Problem>;
        throw new ApiError(res.status, problem.code ?? 'SERVER_ERROR', problem.requestId);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  return { health: (signal?: AbortSignal) => get<Health>('health', signal) };
}
