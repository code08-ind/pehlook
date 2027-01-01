import { z } from 'zod';
import { factChanges, facts } from '../catalog/facts.ts';
import { GROUPS, type Link } from '../catalog/schemas.ts';
import { db } from '../db.ts';
import { ProblemError } from '../http.ts';
import { deletePhoto, photoLinks } from '../media/service.ts';
import { afterCursor, type Page, paged, type Paged } from '../pages.ts';

const name = z.string().trim().min(1).max(120);
const group = z.enum(GROUPS);
const links = {
  variantId: z.uuid().nullable(),
  /** A `product` photo. */
  photoMediaId: z.uuid().nullable(),
  /** A `document` photo. */
  billMediaId: z.uuid().nullable(),
  purchasedOn: z.iso.date().nullable(),
  warrantyEndsOn: z.iso.date().nullable(),
};

/** `POST /owned-items` */
export const newOwned = z.strictObject({
  name,
  group,
  facts: facts.optional(),
  ...z.strictObject(links).partial().shape,
});
/** `PATCH /owned-items/{id}`. Only what is named changes, and null takes it away. */
export const ownedChanges = z
  .strictObject({ name, group, facts: factChanges.shape.facts, ...links })
  .partial()
  .refine((all) => Object.keys(all).length > 0);

interface Row {
  id: string;
  name: string;
  product_group: string;
  variant_id: string | null;
  facts: Record<
    string,
    { value: number | string; unit: string | null; source: string; trust: string }
  >;
  photo_media_id: string | null;
  bill_media_id: string | null;
  purchased_on: string | null;
  warranty_ends_on: string | null;
  created_at: string;
}
export interface Owned {
  id: string;
  name: string;
  group: string;
  variantId: string | null;
  facts: {
    key: string;
    value: number | string;
    unit: string | null;
    trust: string;
    source: string;
  }[];
  photo: Link | null;
  bill: Link | null;
  purchasedOn: string | null;
  warrantyEndsOn: string | null;
  createdAt: string;
}
const COLUMNS =
  'id, name, product_group, variant_id, facts, photo_media_id, bill_media_id, purchased_on, warranty_ends_on, created_at';

const mine = (userId: string) =>
  db().from('owned_items').select(COLUMNS).eq('user_id', userId).is('deleted_at', null);

async function shower(rows: Row[]) {
  const photos = await photoLinks(
    rows.flatMap((row) => [row.photo_media_id ?? [], row.bill_media_id ?? []].flat()),
  );
  return (row: Row): Owned => ({
    id: row.id,
    name: row.name,
    group: row.product_group,
    variantId: row.variant_id,
    facts: Object.entries(row.facts)
      .map(([key, fact]) => ({ key, ...fact }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    photo: photos.get(row.photo_media_id ?? '') ?? null,
    bill: photos.get(row.bill_media_id ?? '') ?? null,
    purchasedOn: row.purchased_on,
    warrantyEndsOn: row.warranty_ends_on,
    createdAt: new Date(row.created_at).toISOString(),
  });
}

async function theirs(userId: string, id: string): Promise<Row> {
  const { data } = await mine(userId).eq('id', id).maybeSingle<Row>().throwOnError();
  if (!data) throw new ProblemError('NOT_FOUND');
  return data;
}

export async function readOwned(userId: string, page: Page): Promise<Paged<Owned>> {
  let rows = mine(userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(page.limit + 1);
  if (page.after) rows = rows.or(afterCursor('created_at', page.after));
  const { data } = await rows.returns<Row[]>().throwOnError();
  return paged(data, page, (row) => row.created_at, await shower(data));
}

async function save(userId: string, key: string | null, id: string | null, item: object) {
  const { data } = await db()
    .rpc('save_owned_item', { p_user: userId, p_key: key, p_id: id, p_item: item })
    .throwOnError();
  const row = await theirs(userId, data);
  return (await shower([row]))(row);
}
export const addOwned = (userId: string, key: string, item: z.infer<typeof newOwned>) =>
  save(userId, key, null, item);

/**
 * A bill goes with the last item that needs it: nothing else shows a bill, so nobody could find and
 * delete it later. One bill can be for several things.
 */
async function dropBill(userId: string, bill: string, except: string) {
  const { count } = await db()
    .from('owned_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('bill_media_id', bill)
    .neq('id', except)
    .is('deleted_at', null)
    .throwOnError();
  if (!count) await deletePhoto(userId, bill);
}

export async function changeOwned(
  userId: string,
  id: string,
  changes: z.infer<typeof ownedChanges>,
) {
  const { bill_media_id: before } = await theirs(userId, id);
  const item = await save(userId, null, id, changes);
  if (before && changes.billMediaId !== undefined && changes.billMediaId !== before) {
    await dropBill(userId, before, id);
  }
  return item;
}

export async function deleteOwned(userId: string, id: string) {
  const { bill_media_id: bill } = await theirs(userId, id);
  // First, so that a failure here can be tried again.
  if (bill) await dropBill(userId, bill, id);
  await db()
    .from('owned_items')
    .update({ deleted_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', id)
    .throwOnError();
  return { id, status: 'deleted' };
}
