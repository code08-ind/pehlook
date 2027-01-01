import { anAdult, call, type SignedIn } from './local.ts';

export const send = (
  method: string,
  path: string,
  { token }: Pick<SignedIn, 'token'>,
  body?: unknown,
  key: string = crypto.randomUUID(),
) => call(method, `/functions/v1/${path}`, { token, body, headers: { 'idempotency-key': key } });

export interface Shopper extends SignedIn {
  photo: string;
  variant: string;
}

/** Someone who agreed, with a photo of themselves and an item of their own. */
export async function aShopper(): Promise<Shopper> {
  const person = await anAdult();
  const { policyVersion } = (await send('GET', 'me/consents', person)).body;
  await send('PUT', 'me/consents/preview_processing', person, { policyVersion });
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind: 'person', mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  await send('POST', `media/${id}/complete`, person);
  const facts = [{ key: 'width_mm', value: 60, source: 'user_tape' }];
  const item = { name: 'Glasses', group: 'wearable', facts };
  const product = (await send('POST', 'products', person, item)).body;
  return { ...person, photo: id, variant: product.variants[0].id };
}

export const wish = ({ photo, variant }: Shopper) => ({
  kind: 'person',
  subjectMediaId: photo,
  items: [{ variantId: variant }],
});
