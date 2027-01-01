import { ProblemError } from '../http.ts';
import { countTurn } from '../identity/repository.ts';
import { openPhoto, photoLinks } from '../media/service.ts';
import { openTag, readOffer, soldAt } from '../shops/tags.ts';
import { gtinOf, tagOf } from './codes.ts';
import {
  confirmWithItem,
  findFacts,
  findProduct,
  findScan,
  findVariants,
  lookAlikes,
  moveScan,
  saveFacts,
  saveItem,
  type ScanRow,
  startScan,
  variantOfBarcode,
  type VariantRow,
} from './repository.ts';
import type { Choice, Draft, Found, NewItem, NewScan, Product, Scan } from './schemas.ts';
import { look, type Seen } from './vision.ts';

/** Each one may call a paid model. */
const PHOTO_SCANS_AN_HOUR = 60;

async function show(rows: VariantRow[]): Promise<Found[]> {
  const first = (row: VariantRow) =>
    row.products.product_media.sort((a, b) => a.position - b.position)[0]?.media_id;
  const links = await photoLinks(rows.flatMap((row) => first(row) ?? []));
  return rows.map((row) => ({
    productId: row.products.id,
    variantId: row.id,
    name: row.products.name,
    brand: row.products.brand,
    group: row.products.product_group,
    label: row.label,
    photo: links.get(first(row) ?? '') ?? null,
  }));
}

export const showVariants = async (userId: string, ids: string[]) =>
  show(await findVariants(userId, ids));

/** Width, height and depth of each variant. A size of the variant itself goes before the product's. */
export async function sizesOf(variantIds: string[]) {
  const names = { width_mm: 'widthMm', height_mm: 'heightMm', depth_mm: 'depthMm' } as const;
  const rows = await findFacts(variantIds, Object.keys(names));
  return new Map(
    rows.map(({ id, facts }) => [
      id,
      Object.fromEntries(
        facts
          .sort((a, b) => Number(!!a.variant_id) - Number(!!b.variant_id))
          .filter((fact) => fact.value_number !== null)
          .map((fact) => [
            names[fact.fact_key as keyof typeof names],
            { value: fact.value_number!, trust: fact.trust, source: fact.source },
          ]),
      ),
    ]),
  );
}

async function showScan(userId: string, row: ScanRow): Promise<Scan> {
  const choices = row.status === 'needs_choice' ? row.candidates : [];
  const [chosen, offer, candidates] = await Promise.all([
    findVariants(userId, row.variant_id ? [row.variant_id] : []).then(show),
    row.offer_id ? readOffer(row.offer_id) : null,
    findVariants(userId, choices).then(show),
  ]);
  return {
    id: row.id,
    method: row.method,
    status: row.status,
    product: chosen[0] ?? null,
    offer,
    candidates,
    draft: row.status === 'confirmed' ? null : row.draft,
    pricePaise: row.price_seen_paise,
    scannedAt: new Date(row.scanned_at).toISOString(),
  };
}

async function theirs(userId: string, id: string): Promise<ScanRow> {
  const row = await findScan(userId, id);
  if (!row) throw new ProblemError('NOT_FOUND');
  return row;
}

type Photo = Awaited<ReturnType<typeof openPhoto>>;

const draftOf = (seen: Seen): Draft => ({
  name: seen.name,
  brand: seen.brand,
  modelNumber: seen.modelNumber,
  group: seen.group,
  facts: seen.facts.map((fact) => ({ ...fact, trust: 'estimated', source: 'ai' })),
});

/**
 * What a scan leads to. Only a shop's tag or an exact barcode selects a product. A photo or a link
 * gives suggestions, and finding nothing is an answer, not an error.
 */
async function match(
  userId: string,
  scan: NewScan,
  photo: Photo | null,
): Promise<Partial<ScanRow>> {
  const visible = async (ids: string[]) => (await findVariants(userId, ids)).map(({ id }) => id);
  const suggest = async (ids: string[], draft: Draft | null = null): Promise<Partial<ScanRow>> => {
    const candidates = await visible(ids);
    return { status: candidates.length ? 'needs_choice' : 'no_match', candidates, draft };
  };

  switch (scan.method) {
    case 'qr': {
      const code = tagOf(scan.code);
      const tag = code && (await openTag(code));
      if (!tag || !(await visible([tag.variantId])).length) return { status: 'no_match' };
      return {
        status: 'confirmed',
        variant_id: tag.variantId,
        offer_id: tag.offer.id,
        price_seen_paise: tag.offer.pricePaise,
      };
    }
    case 'barcode': {
      const gtin = gtinOf(scan.code);
      const variant = gtin && (await variantOfBarcode(gtin));
      if (!variant || !(await visible([variant])).length) return { status: 'no_match' };
      return { status: 'confirmed', variant_id: variant };
    }
    case 'link':
      return suggest(await soldAt(scan.url));
    case 'photo': {
      const seen = photo && (await look(photo));
      return seen ? suggest(await lookAlikes(seen), draftOf(seen)) : { status: 'no_match' };
    }
  }
}

export async function scanItem(userId: string, key: string, scan: NewScan): Promise<Scan> {
  let photo: Photo | null = null;
  if (scan.method === 'photo') {
    // Before the key is used up, so the same request works once the photo is there.
    photo = await openPhoto(userId, scan.mediaId, 'product');
  }
  const id = await startScan(userId, key, scan);
  // A repeat finds a finished scan. If the first try broke halfway, this one finishes it.
  if ((await theirs(userId, id)).status === 'matching') {
    // Here, because each reading of a photo costs money. A repeat of a finished scan reads nothing.
    if (photo) await countTurn(`photo-scan:${userId}`, PHOTO_SCANS_AN_HOUR, '1 hour');
    await moveScan(userId, id, 'matching', await match(userId, scan, photo));
  }
  return readScan(userId, id);
}

export async function readScan(userId: string, id: string): Promise<Scan> {
  return showScan(userId, await theirs(userId, id));
}

export async function confirmScan(userId: string, id: string, choice: Choice): Promise<Scan> {
  const { candidates } = await theirs(userId, id);
  if ('item' in choice) {
    await confirmWithItem(userId, id, choice.item);
    return readScan(userId, id);
  }
  const { variantId } = choice;
  if (candidates.includes(variantId)) {
    await moveScan(userId, id, 'needs_choice', { status: 'confirmed', variant_id: variantId });
  }
  const row = await theirs(userId, id);
  // The same choice twice is fine. Another one is not.
  if (row.status !== 'confirmed' || row.variant_id !== variantId) {
    throw new ProblemError('WRONG_STATE');
  }
  return showScan(userId, row);
}

/** For a QR landing page, without sign-in. */
export async function readTag(text: string | undefined) {
  const code = tagOf(text ?? '');
  const tag = code && (await openTag(code));
  const [product] = tag ? await show(await findVariants(null, [tag.variantId])) : [];
  if (!tag || !product) throw new ProblemError('NOT_FOUND');
  return { product, offer: tag.offer };
}

export async function addItem(userId: string, key: string, item: NewItem): Promise<Product> {
  return readProduct(userId, await saveItem(userId, key, item));
}

export async function readProduct(userId: string, id: string): Promise<Product> {
  const row = await findProduct(userId, id);
  if (!row) throw new ProblemError('NOT_FOUND');
  const links = await photoLinks(row.product_media.map(({ media_id }) => media_id));
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    group: row.product_group,
    description: row.description,
    mine: row.created_by_user_id === userId && row.visibility === 'private',
    photos: row.product_media.flatMap((photo) => {
      const link = links.get(photo.media_id);
      return link ? [{ ...link, variantId: photo.variant_id, view: photo.view }] : [];
    }),
    variants: row.product_variants.map((variant) => ({
      id: variant.id,
      label: variant.label,
      colour: variant.colour_name,
      size: variant.size_label,
    })),
    facts: row.product_facts.map((fact) => ({
      key: fact.fact_key,
      variantId: fact.variant_id,
      value: fact.value_number ?? fact.value_text,
      unit: fact.unit,
      trust: fact.trust,
      source: fact.source,
      observedAt: new Date(fact.observed_at).toISOString(),
    })),
  };
}

export async function changeFacts(userId: string, id: string, facts: unknown[]): Promise<Product> {
  const { mine } = await readProduct(userId, id);
  if (!mine) throw new ProblemError('FORBIDDEN');
  await saveFacts(userId, id, facts);
  return readProduct(userId, id);
}
