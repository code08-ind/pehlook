import { z } from 'zod';
import { db } from '../db.ts';
import { ProblemError } from '../http.ts';
import { afterCursor, type Page, paged, type Paged } from '../pages.ts';
import { type Shop, shopsOfOffers } from '../shops/tags.ts';
import type { Found } from './schemas.ts';
import { showVariants } from './service.ts';

const moment = z.iso.datetime({ offset: true });
const filters = z.object({
  shopId: z.uuid().optional(),
  /** With its own time zone, because only the app knows which day the person means. */
  from: moment.optional(),
  to: moment.optional(),
});
export function filtersOf(req: Request) {
  const { success, data } = filters.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!success) throw new ProblemError('INVALID_REQUEST');
  return data;
}

export interface PastScan {
  id: string;
  method: string;
  status: string;
  product: Found | null;
  /** Where it was seen, even if the shop no longer has it. */
  shop: Shop | null;
  pricePaise: number | null;
  scannedAt: string;
}
interface Row {
  id: string;
  method: string;
  status: string;
  variant_id: string | null;
  offer_id: string | null;
  price_seen_paise: number | null;
  scanned_at: string;
}

/** What led to an item, or still can. Scans that found nothing would only be in the way. */
export async function readHistory(
  userId: string,
  page: Page,
  { shopId, from, to }: z.infer<typeof filters>,
): Promise<Paged<PastScan>> {
  const columns = 'id, method, status, variant_id, offer_id, price_seen_paise, scanned_at';
  let rows = db()
    .from('scans')
    .select(shopId ? `${columns}, offers!inner(shop_id)` : columns)
    .eq('user_id', userId)
    .in('status', ['confirmed', 'needs_choice'])
    .order('scanned_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(page.limit + 1);
  if (shopId) rows = rows.eq('offers.shop_id', shopId);
  if (from) rows = rows.gte('scanned_at', from);
  if (to) rows = rows.lt('scanned_at', to);
  if (page.after) rows = rows.or(afterCursor('scanned_at', page.after));
  const { data } = await rows.returns<Row[]>().throwOnError();
  const [products, shops] = await Promise.all([
    showVariants(userId, [...new Set(data.flatMap((row) => row.variant_id ?? []))]),
    shopsOfOffers(data.flatMap((row) => row.offer_id ?? [])),
  ]);
  return paged(
    data,
    page,
    (row) => row.scanned_at,
    (row) => ({
      id: row.id,
      method: row.method,
      status: row.status,
      product: products.find(({ variantId }) => variantId === row.variant_id) ?? null,
      shop: shops.get(row.offer_id ?? '') ?? null,
      pricePaise: row.price_seen_paise,
      scannedAt: new Date(row.scanned_at).toISOString(),
    }),
  );
}

/** Takes a scan out of the history. An item it added stays. */
export async function deleteScan(userId: string, id: string) {
  const { data } = await db()
    .from('scans')
    .delete()
    .eq('user_id', userId)
    .eq('id', id)
    .select('id')
    .throwOnError();
  if (!data.length) throw new ProblemError('NOT_FOUND');
  return { id, status: 'deleted' };
}
