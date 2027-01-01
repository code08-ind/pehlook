import { z } from 'zod';
import { db } from '../db.ts';
import { ProblemError } from '../http.ts';
import { viewLink } from '../media/files.ts';

/** `POST /me/data-requests` */
export const newRequest = z.strictObject({ kind: z.enum(['export', 'delete_account']) });

const LINK_SECONDS = 300;
const EXPORTS_A_DAY = 3;
const DAY_MS = 86_400_000;

interface Row {
  id: string;
  kind: 'export' | 'delete_account';
  status: 'open' | 'running' | 'done' | 'failed';
  requested_at: string;
  completed_at: string | null;
  files_until: string | null;
  export_parts: { number: number; storage_key: string | null; byte_size: number | null }[];
}
export interface DataRequest {
  id: string;
  kind: Row['kind'];
  status: Row['status'];
  requestedAt: string;
  completedAt: string | null;
  /** When the files of an export are deleted, or were. */
  availableUntil: string | null;
  files: { name: string; byteSize: number; url: string; expiresAt: string }[];
}
const iso = (time: string | null) => time && new Date(time).toISOString();

export async function readRequest(userId: string, id: string): Promise<DataRequest> {
  const { data: row } = await db()
    .from('data_requests')
    .select(
      'id, kind, status, requested_at, completed_at, files_until, export_parts(number, storage_key, byte_size)',
    )
    .eq('user_id', userId)
    .eq('id', id)
    .order('number', { referencedTable: 'export_parts' })
    .maybeSingle<Row>()
    .throwOnError();
  if (!row) throw new ProblemError('NOT_FOUND');
  const open =
    row.status === 'done' && !!row.files_until && Date.parse(row.files_until) > Date.now();
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    requestedAt: new Date(row.requested_at).toISOString(),
    completedAt: iso(row.completed_at),
    availableUntil: iso(row.files_until),
    files: await Promise.all(
      (open ? row.export_parts : []).flatMap(({ storage_key: key, byte_size }) =>
        key
          ? [
              (async () => ({
                name: key.slice(key.lastIndexOf('/') + 1),
                byteSize: byte_size ?? 0,
                ...(await viewLink(key, LINK_SECONDS)),
              }))(),
            ]
          : [],
      ),
    ),
  };
}

/** Counts the exports themselves, so that a repeat or a refused request costs nothing. */
async function limitExports(userId: string, key: string) {
  const [repeat, { data: recent }] = await Promise.all([
    db().rpc('is_repeat', { p_user: userId, p_key: key }).throwOnError(),
    db()
      .from('data_requests')
      .select('requested_at')
      .eq('user_id', userId)
      .eq('kind', 'export')
      .gt('requested_at', new Date(Date.now() - DAY_MS).toISOString())
      .order('requested_at', { ascending: false })
      .limit(EXPORTS_A_DAY)
      .returns<{ requested_at: string }[]>()
      .throwOnError(),
  ]);
  const oldest = recent[EXPORTS_A_DAY - 1];
  if (repeat.data || !oldest) return;
  const wait = Date.parse(oldest.requested_at) + DAY_MS - Date.now();
  throw new ProblemError('TOO_MANY_REQUESTS', Math.max(1, Math.ceil(wait / 1000)));
}

export async function askRequest(
  userId: string,
  key: string,
  { kind }: z.infer<typeof newRequest>,
): Promise<DataRequest> {
  if (kind === 'export') await limitExports(userId, key);
  const { data } = await db()
    .rpc('ask_data_request', { p_user: userId, p_key: key, p_kind: kind })
    .throwOnError();
  return readRequest(userId, data);
}
