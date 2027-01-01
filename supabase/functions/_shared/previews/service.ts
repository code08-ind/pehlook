import { creditsLeft, wasReturned } from '../billing/credits.ts';
import { tagOf } from '../catalog/codes.ts';
import { sizesOf, showVariants } from '../catalog/service.ts';
import { ProblemError } from '../http.ts';
import { countNew } from '../identity/repository.ts';
import { photoLinks } from '../media/service.ts';
import { deleteFiles } from '../privacy/files.ts';
import { type Page, paged, type Paged } from '../pages.ts';
import {
  cancelQueued,
  findPreview,
  findPreviews,
  removePreview,
  type Row,
  startPreview,
} from './repository.ts';
import type { NewPreview, PastPreview, Preview } from './schemas.ts';

const PREVIEWS_A_MINUTE = 10;
const POLL_MS = 2000;
const ENDED = ['ready', 'declined', 'failed', 'cancelled'];

async function theirs(userId: string, id: string): Promise<Row> {
  const row = await findPreview(userId, id);
  if (!row) throw new ProblemError('NOT_FOUND');
  return row;
}

async function show(userId: string, row: Row): Promise<Preview> {
  const ids = row.preview_items.map((item) => item.variant_id);
  const [products, sizes, links, creditReturned] = await Promise.all([
    showVariants(userId, ids),
    sizesOf(ids),
    photoLinks(row.status === 'ready' && row.result_media_id ? [row.result_media_id] : []),
    wasReturned(row.id),
  ]);
  const toScale = row.preview_items.every((item) => item.true_scale);
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    pollAfterMs: ENDED.includes(row.status) ? null : POLL_MS,
    isAiGenerated: true,
    image: links.get(row.result_media_id ?? '') ?? null,
    items: row.preview_items.map((item) => ({
      variantId: item.variant_id,
      product: products.find(({ variantId }) => variantId === item.variant_id) ?? null,
      trueScale: item.true_scale,
      dimensions: sizes.get(item.variant_id) ?? {},
    })),
    guesses: row.guesses,
    notices: ['COLOUR_MAY_DIFFER', ...(toScale ? [] : ['SIZE_NOT_TO_SCALE'])],
    declineReason: row.decline_reason,
    creditReturned,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function askPreview(userId: string, key: string, preview: NewPreview) {
  await countNew(userId, key, 'preview', PREVIEWS_A_MINUTE, '1 minute');
  const { sponsorTag, ...rest } = preview;
  // The tag may come as the address in the QR. One that pays for nothing is no error.
  const tag = tagOf(sponsorTag ?? '');
  const wanted = tag ? { ...rest, sponsorTag: tag } : rest;
  const { id, status } = await theirs(userId, await startPreview(userId, key, wanted));
  return {
    id,
    status,
    pollAfterMs: ENDED.includes(status) ? null : POLL_MS,
    creditsLeft: await creditsLeft(userId),
  };
}

export async function readPreview(userId: string, id: string): Promise<Preview> {
  return show(userId, await theirs(userId, id));
}

export async function readPreviews(userId: string, page: Page): Promise<Paged<PastPreview>> {
  const rows = await findPreviews(userId, page);
  const itemsOf = (row: Row) => row.preview_items.map((item) => item.variant_id);
  const [products, links] = await Promise.all([
    showVariants(userId, [...new Set(rows.flatMap(itemsOf))]),
    photoLinks(rows.flatMap((row) => (row.status === 'ready' && row.result_media_id) || [])),
  ]);
  return paged(
    rows,
    page,
    (row) => row.created_at,
    (row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      image: links.get(row.result_media_id ?? '') ?? null,
      products: products.filter(({ variantId }) => itemsOf(row).includes(variantId)),
      createdAt: new Date(row.created_at).toISOString(),
    }),
  );
}

/** Stops a preview that still waits. One that is being made has already cost money. */
export async function cancelPreview(userId: string, id: string): Promise<Preview> {
  await cancelQueued(userId, id);
  const row = await theirs(userId, id);
  if (row.status !== 'cancelled') throw new ProblemError('WRONG_STATE');
  return show(userId, row);
}

/** With its picture. One that is being made can't be deleted until it ends. */
export async function deletePreview(userId: string, id: string) {
  await deleteFiles(await removePreview(userId, id));
  return { id, status: 'deleted' };
}
