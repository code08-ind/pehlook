import { db } from '../db.ts';
import { afterCursor, type Page, paged, type Paged } from '../pages.ts';

interface Balance {
  accountId: string;
  freeLeft: number;
  paidLeft: number;
  freeResetsAt: string;
}
interface Row {
  id: string;
  change: number;
  bucket: 'free' | 'paid';
  reason: string;
  preview_id: string | null;
  created_at: string;
}

export interface Credits extends Omit<Balance, 'accountId'> {
  history: Paged<{
    id: string;
    change: number;
    bucket: 'free' | 'paid';
    reason: string;
    previewId: string | null;
    createdAt: string;
  }>;
}

const balanceOf = async (userId: string): Promise<Balance> =>
  (await db().rpc('read_credits', { p_user: userId }).throwOnError()).data;

export async function creditsLeft(userId: string): Promise<number> {
  const { freeLeft, paidLeft } = await balanceOf(userId);
  return freeLeft + paidLeft;
}

export async function readCredits(userId: string, page: Page): Promise<Credits> {
  const { accountId, freeLeft, paidLeft, freeResetsAt } = await balanceOf(userId);
  let rows = db()
    .from('credit_entries')
    .select('id, change, bucket, reason, preview_id, created_at')
    .eq('account_id', accountId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(page.limit + 1);
  if (page.after) rows = rows.or(afterCursor('created_at', page.after));
  const { data } = await rows.returns<Row[]>().throwOnError();
  return {
    freeLeft,
    paidLeft,
    freeResetsAt: new Date(freeResetsAt).toISOString(),
    history: paged(
      data,
      page,
      (row) => row.created_at,
      (row) => ({
        id: row.id,
        change: row.change,
        bucket: row.bucket,
        reason: row.reason,
        previewId: row.preview_id,
        createdAt: new Date(row.created_at).toISOString(),
      }),
    ),
  };
}

export async function wasReturned(previewId: string): Promise<boolean> {
  const { count } = await db()
    .from('credit_entries')
    .select('id', { count: 'exact', head: true })
    .eq('preview_id', previewId)
    .eq('reason', 'preview_return')
    .throwOnError();
  return !!count;
}
