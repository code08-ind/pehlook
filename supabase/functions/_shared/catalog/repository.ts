import { db } from '../db.ts';
import type { Draft, NewItem, NewScan } from './schemas.ts';
import type { Seen } from './vision.ts';

export interface VariantRow {
  id: string;
  label: string;
  products: {
    id: string;
    name: string;
    brand: string | null;
    product_group: string;
    visibility: string;
    created_by_user_id: string | null;
    product_media: { media_id: string; position: number }[];
  };
}

/** Public products, and a person's own. Anything else is as if it did not exist. */
const maySee = (
  userId: string | null,
  {
    visibility,
    created_by_user_id: maker,
  }: { visibility: string; created_by_user_id: string | null },
) => visibility === 'public' || (visibility === 'private' && userId !== null && maker === userId);

/** In the order asked for, without the ones this person may not see. */
export async function findVariants(userId: string | null, ids: string[]): Promise<VariantRow[]> {
  if (!ids.length) return [];
  const { data } = await db()
    .from('product_variants')
    .select(
      'id, label, products!inner(id, name, brand, product_group, visibility, created_by_user_id, product_media(media_id, position))',
    )
    .in('id', ids)
    .returns<VariantRow[]>()
    .throwOnError();
  return ids.flatMap((id) => data.filter((row) => row.id === id && maySee(userId, row.products)));
}

export async function variantOfBarcode(gtin: string): Promise<string | null> {
  const { data } = await db()
    .from('product_identifiers')
    .select('variant_id')
    .eq('scheme', 'gtin')
    .eq('value', gtin)
    .maybeSingle<{ variant_id: string }>()
    .throwOnError();
  return data?.variant_id ?? null;
}

export async function lookAlikes({ group, brand, modelNumber, name }: Seen): Promise<string[]> {
  const { data } = await db()
    .rpc('match_products', { p_group: group, p_brand: brand, p_model: modelNumber, p_name: name })
    .throwOnError();
  return data;
}

export interface ScanRow {
  id: string;
  method: string;
  status: 'matching' | 'needs_choice' | 'confirmed' | 'no_match';
  variant_id: string | null;
  offer_id: string | null;
  candidates: string[];
  draft: Draft | null;
  price_seen_paise: number | null;
  scanned_at: string;
}
const SCAN =
  'id, method, status, variant_id, offer_id, candidates, draft, price_seen_paise, scanned_at';

export async function findScan(userId: string, id: string): Promise<ScanRow | null> {
  const { data } = await db()
    .from('scans')
    .select(SCAN)
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle<ScanRow>()
    .throwOnError();
  return data;
}

export async function startScan(userId: string, key: string, scan: NewScan): Promise<string> {
  // What a QR held may be private, such as a payment, so only its fingerprint is kept with the key.
  const { data } = await db()
    .rpc('start_scan', {
      p_user: userId,
      p_key: key,
      p_request: scan,
      p_media: scan.method === 'photo' ? scan.mediaId : null,
    })
    .throwOnError();
  return data;
}

/** Changes a scan that is still in one state. Nothing happens if another request was first. */
export async function moveScan(
  userId: string,
  id: string,
  from: ScanRow['status'],
  to: Partial<ScanRow>,
) {
  await db()
    .from('scans')
    .update(to)
    .eq('user_id', userId)
    .eq('id', id)
    .eq('status', from)
    .throwOnError();
}

export async function confirmWithItem(userId: string, scanId: string, item: NewItem) {
  await db()
    .rpc('confirm_scan_with_item', { p_user: userId, p_scan: scanId, p_item: item })
    .throwOnError();
}

export async function saveItem(userId: string, key: string, item: NewItem): Promise<string> {
  const { data } = await db()
    .rpc('save_item', { p_user: userId, p_key: key, p_item: item })
    .throwOnError();
  return data;
}

export async function saveFacts(userId: string, productId: string, facts: unknown[]) {
  await db()
    .rpc('save_facts', { p_user: userId, p_product: productId, p_facts: facts })
    .throwOnError();
}

interface ProductRow {
  id: string;
  name: string;
  brand: string | null;
  product_group: string;
  description: string | null;
  visibility: string;
  created_by_user_id: string | null;
  product_variants: {
    id: string;
    label: string;
    colour_name: string | null;
    size_label: string | null;
  }[];
  product_media: { media_id: string; variant_id: string | null; view: string; position: number }[];
  product_facts: {
    fact_key: string;
    variant_id: string | null;
    value_number: number | null;
    value_text: string | null;
    unit: string | null;
    trust: string;
    source: string;
    observed_at: string;
  }[];
}

export async function findProduct(userId: string, id: string): Promise<ProductRow | null> {
  const { data } = await db()
    .from('products')
    .select(
      'id, name, brand, product_group, description, visibility, created_by_user_id, product_variants(id, label, colour_name, size_label), product_media(media_id, variant_id, view, position), product_facts(fact_key, variant_id, value_number, value_text, unit, trust, source, observed_at)',
    )
    .eq('id', id)
    .is('product_facts.replaced_at', null)
    .order('label', { referencedTable: 'product_variants' })
    .order('position', { referencedTable: 'product_media' })
    .order('fact_key', { referencedTable: 'product_facts' })
    .maybeSingle<ProductRow>()
    .throwOnError();
  return data && maySee(userId, data) ? data : null;
}

type FactRow = ProductRow['product_facts'][number];

/** The current facts with these names, for each variant. */
export async function findFacts(
  variantIds: string[],
  keys: string[],
): Promise<{ id: string; facts: FactRow[] }[]> {
  const { data } = await db()
    .from('product_variants')
    .select(
      'id, products!inner(product_facts(fact_key, variant_id, value_number, value_text, unit, trust, source, observed_at))',
    )
    .in('id', variantIds)
    .in('products.product_facts.fact_key', keys)
    .is('products.product_facts.replaced_at', null)
    .returns<{ id: string; products: { product_facts: FactRow[] } }[]>()
    .throwOnError();
  return data.map(({ id, products }) => ({
    id,
    facts: products.product_facts.filter((fact) => !fact.variant_id || fact.variant_id === id),
  }));
}
