import { db } from '../db.ts';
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

export async function findPreview(userId: string, id: string): Promise<Row | null> {
  const { data } = await db()
    .from('previews')
    .select(
      'id, kind, status, result_media_id, guesses, decline_reason, created_at, preview_items(variant_id, position, true_scale)',
    )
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
