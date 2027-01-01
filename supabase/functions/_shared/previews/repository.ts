import { db } from '../db.ts';
import { afterCursor, type Page } from '../pages.ts';
import type { NewPreview } from './schemas.ts';

export interface Row {
  id: string;
  kind: string;
  status: string;
  result_media_id: string | null;
  guesses: unknown[];
  decline_reason: string | null;
  created_at: string;
  preview_items: { variant_id: string; position: number; true_scale: boolean }[];
}

export async function startPreview(userId: string, key: string, preview: NewPreview) {
  const { data } = await db()
    .rpc('start_preview', { p_user: userId, p_key: key, p_request: preview })
    .throwOnError();
  return data as string;
}

const COLUMNS =
  'id, kind, status, result_media_id, guesses, decline_reason, created_at, preview_items(variant_id, position, true_scale)';

export async function findPreview(userId: string, id: string): Promise<Row | null> {
  const { data } = await db()
    .from('previews')
    .select(COLUMNS)
    .eq('user_id', userId)
    .eq('id', id)
    .is('deleted_at', null)
    .order('position', { referencedTable: 'preview_items' })
    .maybeSingle<Row>()
    .throwOnError();
  return data;
}

/** Only while it waits. The queue finds out when the job's turn comes. */
export async function cancelQueued(userId: string, id: string) {
  await db()
    .from('previews')
    .update({ status: 'cancelled', completed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', id)
    .eq('status', 'queued')
    .throwOnError();
}

/** One more than asked for, to know if there is another page. Cancelled ones have nothing to show. */
export async function findPreviews(userId: string, { limit, after }: Page): Promise<Row[]> {
  let rows = db()
    .from('previews')
    .select(COLUMNS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .order('position', { referencedTable: 'preview_items' })
    .limit(limit + 1);
  if (after) rows = rows.or(afterCursor('created_at', after));
  const { data } = await rows.returns<Row[]>().throwOnError();
  return data;
}

/** Returns the names of its files. */
export async function removePreview(userId: string, id: string): Promise<string[]> {
  return (await db().rpc('delete_preview', { p_user: userId, p_id: id }).throwOnError()).data;
}
