import { AwsClient } from 'aws4fetch';
import { setting } from '../db.ts';

/**
 * Private photo storage: Cloudflare R2, or on this Mac the local Supabase, which speaks the same
 * language (S3). Nothing in it can be opened without a link signed here.
 */
const make = () =>
  new AwsClient({
    accessKeyId: setting('R2_ACCESS_KEY_ID'),
    secretAccessKey: setting('R2_SECRET_ACCESS_KEY'),
    service: 's3',
    region: 'auto',
    retries: 2,
  });
let client: AwsClient | undefined;
const files = () => (client ??= make());

/** Photos that people send and pictures that we make are kept apart. */
const bucketOf = (key: string) =>
  setting(key.startsWith('made/') ? 'R2_PREVIEWS_BUCKET' : 'R2_PHOTOS_BUCKET');
const address = (base: string, key: string) => new URL(`${base}/${bucketOf(key)}/${key}`);

/** Its code is logged, and never the address, which holds a signature. */
class StorageError extends Error {
  readonly code: string;
  constructor(status: number) {
    super('The file storage refused');
    this.code = `STORAGE_${status}`;
  }
}

async function ask(method: string, key: string, init: RequestInit = {}) {
  const res = await files().fetch(address(setting('R2_ENDPOINT'), key), { method, ...init });
  if (res.ok) return res;
  const reason = await res.text();
  if (res.status === 404 && reason.includes('<Code>NoSuchKey</Code>')) return null;
  throw new StorageError(res.status);
}

/** Returns null if there is no such file, or if it is larger than `limit`. */
export async function readFile(key: string, limit: number): Promise<Uint8Array | null> {
  const res = await ask('GET', key);
  if (!res) return null;
  if (Number(res.headers.get('content-length')) > limit) {
    await res.body?.cancel();
    return null;
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function saveFile(key: string, bytes: Uint8Array<ArrayBuffer>, mimeType: string) {
  const res = await ask('PUT', key, { body: bytes, headers: { 'Content-Type': mimeType } });
  await res?.body?.cancel();
}

/** Deleting a file that is already gone is fine. */
export async function deleteFile(key: string) {
  const res = await ask('DELETE', key);
  await res?.body?.cancel();
}

/** A link that works for one file, one method and a short time. Changing any of it breaks it. */
async function sign(method: string, key: string, seconds: number, headers?: HeadersInit) {
  // A phone can't reach the address that functions use inside the local Supabase.
  const base = Deno.env.get('R2_LINK_ENDPOINT') ?? setting('R2_ENDPOINT');
  const url = address(base, key);
  url.searchParams.set('X-Amz-Expires', String(seconds));
  const now = Date.now();
  const signed = await files().sign(url, {
    method,
    headers,
    // All headers, so that storage refuses another type or size than was asked for.
    aws: { signQuery: true, allHeaders: true },
  });
  return { url: signed.url, expiresAt: new Date(now + seconds * 1000).toISOString() };
}

export const viewLink = (key: string, seconds: number) => sign('GET', key, seconds);

export async function uploadLink(key: string, mimeType: string, byteSize: number, seconds: number) {
  const headers = { 'Content-Type': mimeType };
  const link = await sign('PUT', key, seconds, { ...headers, 'Content-Length': String(byteSize) });
  return { method: 'PUT', ...link, headers };
}
