import { z } from 'zod';
import type { Found } from '../catalog/schemas.ts';
import { showVariants } from '../catalog/service.ts';
import { db } from '../db.ts';
import { ProblemError } from '../http.ts';
import { afterCursor, type Page, paged, type Paged } from '../pages.ts';
import { type Offer, openOffers } from '../shops/tags.ts';

const name = z.string().trim().min(1).max(60);
const budgetPaise = z.int().min(0).max(1e12);

/** `POST /lists` */
export const newList = z.strictObject({
  name,
  kind: z.enum(['favourites', 'shortlist', 'wedding_kit', 'home_kit']).default('favourites'),
  budgetPaise: budgetPaise.optional(),
});
/** `PATCH /lists/{id}`. Null takes the budget away. */
export const listChanges = z
  .strictObject({ name, budgetPaise: budgetPaise.nullable() })
  .partial()
  .refine((all) => Object.keys(all).length > 0);
/** `PUT /lists/{id}/items/{variantId}`. Only what is named changes. */
export const itemChanges = z
  .strictObject({
    offerId: z.uuid().nullable(),
    previewId: z.uuid().nullable(),
    section: z.string().trim().min(1).max(40).nullable(),
    state: z.enum(['considering', 'rejected', 'bought']),
  })
  .partial();

interface ListRow {
  id: string;
  name: string;
  kind: string;
  budget_paise: number | null;
  created_at: string;
}
interface ItemRow {
  variant_id: string;
  offer_id: string | null;
  preview_id: string | null;
  section: string | null;
  state: string;
  bought_at: string | null;
  added_at: string;
  price_paise: number | null;
  price_from: 'offer' | 'scan' | null;
}
interface Totals {
  items: number;
  /** Without what was rejected. */
  totalPaise: number;
  withoutPrice: number;
}
type Doubt =
  | { code: 'ALREADY_OWNED'; variantId: string; ownedItem: { id: string; name: string } }
  | {
      code: 'DOES_NOT_FIT';
      variantId: string;
      checkId: string;
      checkKind: string;
      marginMm: number | null;
    };
/** Each warning carries its reason. The apps have the words for each code. */
type Warning = Doubt | { code: 'OVER_BUDGET'; overByPaise: number };

export interface ListSummary extends Totals {
  id: string;
  name: string;
  kind: string;
  budgetPaise: number | null;
  createdAt: string;
}
export interface List extends Omit<ListSummary, 'items'> {
  items: {
    variantId: string;
    product: Found | null;
    offer: Offer | null;
    previewId: string | null;
    section: string | null;
    state: string;
    boughtAt: string | null;
    addedAt: string;
    pricePaise: number | null;
    /** The shop's price now, or the one seen at the last scan. */
    priceFrom: 'offer' | 'scan' | null;
  }[];
  warnings: Warning[];
}

const COLUMNS = 'id, name, kind, budget_paise, created_at';
const NOTHING: Totals = { items: 0, totalPaise: 0, withoutPrice: 0 };
const iso = (time: string) => new Date(time).toISOString();

async function theirs(userId: string, id: string): Promise<ListRow> {
  const { data } = await db()
    .from('lists')
    .select(COLUMNS)
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle<ListRow>()
    .throwOnError();
  if (!data) throw new ProblemError('NOT_FOUND');
  return data;
}

async function totalsOf(userId: string, lists: string[]): Promise<Record<string, Totals>> {
  const { data } = await db().rpc('list_totals', { p_user: userId, p_lists: lists }).throwOnError();
  return data;
}

const summary = (row: ListRow, totals: Totals): ListSummary => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  budgetPaise: row.budget_paise,
  createdAt: iso(row.created_at),
  ...totals,
});

export async function readLists(userId: string, page: Page): Promise<Paged<ListSummary>> {
  let rows = db()
    .from('lists')
    .select(COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(page.limit + 1);
  if (page.after) rows = rows.or(afterCursor('created_at', page.after));
  const { data } = await rows.returns<ListRow[]>().throwOnError();
  const totals = await totalsOf(
    userId,
    data.map(({ id }) => id),
  );
  return paged(
    data,
    page,
    (row) => row.created_at,
    (row) => summary(row, totals[row.id] ?? NOTHING),
  );
}

export async function readList(userId: string, id: string): Promise<List> {
  const row = await theirs(userId, id);
  const [{ data: items }, { data: doubts }, totals] = await Promise.all([
    db()
      .rpc('priced_items', { p_user: userId, p_lists: [id] })
      .returns<ItemRow[]>()
      .throwOnError(),
    db().rpc('list_doubts', { p_user: userId, p_list: id }).throwOnError(),
    totalsOf(userId, [id]),
  ]);
  const rows = items as ItemRow[];
  const [products, offers] = await Promise.all([
    showVariants(
      userId,
      rows.map((item) => item.variant_id),
    ),
    openOffers(rows.flatMap((item) => item.offer_id ?? [])),
  ]);
  const known = totals[id] ?? NOTHING;
  const over = row.budget_paise === null ? 0 : known.totalPaise - row.budget_paise;
  return {
    ...summary(row, known),
    items: rows.map((item) => ({
      variantId: item.variant_id,
      product: products.find(({ variantId }) => variantId === item.variant_id) ?? null,
      offer: offers.get(item.offer_id ?? '') ?? null,
      previewId: item.preview_id,
      section: item.section,
      state: item.state,
      boughtAt: item.bought_at && iso(item.bought_at),
      addedAt: iso(item.added_at),
      pricePaise: item.price_paise,
      priceFrom: item.price_from,
    })),
    warnings: [
      ...(over > 0 ? [{ code: 'OVER_BUDGET' as const, overByPaise: over }] : []),
      ...(doubts as Doubt[]),
    ],
  };
}

export async function addList(userId: string, key: string, list: z.infer<typeof newList>) {
  const { data } = await db()
    .rpc('create_list', { p_user: userId, p_key: key, p_list: list })
    .throwOnError();
  return readList(userId, data);
}

export async function changeList(
  userId: string,
  id: string,
  { name, budgetPaise }: z.infer<typeof listChanges>,
) {
  await db()
    .from('lists')
    // What is undefined is left out.
    .update({ name, budget_paise: budgetPaise })
    .eq('user_id', userId)
    .eq('id', id)
    .throwOnError();
  return readList(userId, id);
}

export async function deleteList(userId: string, id: string) {
  await theirs(userId, id);
  await db().from('lists').delete().eq('user_id', userId).eq('id', id).throwOnError();
  return { id, status: 'deleted' };
}

export async function putItem(
  userId: string,
  id: string,
  variantId: string,
  item: z.infer<typeof itemChanges>,
) {
  await db()
    .rpc('put_list_item', { p_user: userId, p_list: id, p_variant: variantId, p_item: item })
    .throwOnError();
  return readList(userId, id);
}

/** Fine for an item that is no longer there, as when a phone sends the same change twice. */
export async function removeItem(userId: string, id: string, variantId: string) {
  await theirs(userId, id);
  await db()
    .from('list_items')
    .delete()
    .eq('list_id', id)
    .eq('variant_id', variantId)
    .throwOnError();
  return readList(userId, id);
}
