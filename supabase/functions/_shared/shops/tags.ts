import { db } from '../db.ts';

/** What a shop asks for an item, as it is now. */
export interface Offer {
  id: string;
  pricePaise: number | null;
  stock: string;
  checkedAt: string;
  shop: { id: string; name: string; city: string | null } | null;
  onlineSeller: string | null;
}

interface Row {
  id: string;
  variant_id: string;
  price_paise: number | null;
  stock_status: string;
  checked_at: string;
  archived_at: string | null;
  online_seller: string | null;
  shops: { id: string; name: string; city: string | null; status: string } | null;
}
const COLUMNS =
  'id, variant_id, price_paise, stock_status, checked_at, archived_at, online_seller, shops(id, name, city, status)';

const shown = (row: Row): Offer => ({
  id: row.id,
  pricePaise: row.price_paise,
  stock: row.stock_status,
  checkedAt: new Date(row.checked_at).toISOString(),
  shop: row.shops && { id: row.shops.id, name: row.shops.name, city: row.shops.city },
  onlineSeller: row.online_seller,
});

/** Shops that wait for their check, or were stopped, are not shown to shoppers. */
const isOpen = (row: Row) => !row.archived_at && (!row.shops || row.shops.status === 'verified');

/** The offer behind a working tag. */
export async function openTag(code: string): Promise<{ variantId: string; offer: Offer } | null> {
  const { data } = await db()
    .from('qr_tags')
    .select(`offers!inner(${COLUMNS})`)
    .eq('code', code)
    .is('disabled_at', null)
    .maybeSingle<{ offers: Row }>()
    .throwOnError();
  if (!data || !isOpen(data.offers)) return null;
  return { variantId: data.offers.variant_id, offer: shown(data.offers) };
}

export async function readOffer(id: string): Promise<Offer | null> {
  const { data } = await db()
    .from('offers')
    .select(COLUMNS)
    .eq('id', id)
    .maybeSingle<Row>()
    .throwOnError();
  return data && isOpen(data) ? shown(data) : null;
}

/** Variants known to be sold at an address. The page itself is never opened. */
export async function soldAt(url: string): Promise<string[]> {
  const { origin, pathname, search } = new URL(url);
  const { data } = await db()
    .from('offers')
    .select(COLUMNS)
    .in('url', [origin + pathname + search, origin + pathname])
    .is('archived_at', null)
    .limit(5)
    .returns<Row[]>()
    .throwOnError();
  return [...new Set(data.filter(isOpen).map((row) => row.variant_id))];
}
