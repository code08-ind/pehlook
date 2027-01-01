import { db } from '../db.ts';
import type { Clean } from './clean.ts';
import type { NewPhoto } from './schemas.ts';

export interface Row {
  id: string;
  kind: string;
  status: 'pending' | 'ready' | 'rejected' | 'deleted';
  storage_key: string;
  mime_type: string;
  width_px: number | null;
  height_px: number | null;
  expires_at: string | null;
}

export async function findPhoto(userId: string, id: string): Promise<Row | null> {
  const { data } = await db()
    .from('media_assets')
    .select('id, kind, status, storage_key, mime_type, width_px, height_px, expires_at')
    .eq('owner_user_id', userId)
    .eq('id', id)
    .maybeSingle<Row>()
    .throwOnError();
  return data;
}

/** The same key and request give the same photo for 24 hours. */
export async function startUpload(userId: string, key: string, photo: NewPhoto): Promise<string> {
  const { data } = await db()
    .rpc('start_upload', {
      p_user: userId,
      p_key: key,
      p_kind: photo.kind,
      p_mime: photo.mimeType,
      p_size: photo.byteSize,
    })
    .throwOnError();
  return data;
}

/** False if the photo is no longer waiting, for example because it was deleted meanwhile. */
export async function finishUpload(
  userId: string,
  id: string,
  storageKey: string,
  { bytes, mimeType, width, height }: Clean,
): Promise<boolean> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const { data } = await db()
    .rpc('finish_upload', {
      p_user: userId,
      p_id: id,
      p_storage_key: storageKey,
      p_mime: mimeType,
      p_width: width,
      p_height: height,
      p_size: bytes.length,
      p_sha256: `\\x${Array.from(sum, (byte) => byte.toString(16).padStart(2, '0')).join('')}`,
    })
    .throwOnError();
  return data;
}

export async function rejectUpload(userId: string, id: string) {
  await db()
    .from('media_assets')
    .update({ status: 'rejected' })
    .eq('owner_user_id', userId)
    .eq('id', id)
    .eq('status', 'pending')
    .throwOnError();
}

/** From here on nobody can open it. Returns where its file was, or null if it isn't theirs. */
export async function markDeleted(userId: string, id: string): Promise<string | null> {
  const { data } = await db()
    .from('media_assets')
    .update({ status: 'deleted', deleted_at: new Date().toISOString() })
    .eq('owner_user_id', userId)
    .eq('id', id)
    .select('storage_key')
    .maybeSingle<{ storage_key: string }>()
    .throwOnError();
  return data?.storage_key ?? null;
}

/** Ready photos by ID, whoever owns them. */
export async function findReady(ids: string[]): Promise<Row[]> {
  const { data } = await db()
    .from('media_assets')
    .select('id, kind, status, storage_key, mime_type, width_px, height_px, expires_at')
    .in('id', ids)
    .eq('status', 'ready')
    .returns<Row[]>()
    .throwOnError();
  return data;
}
