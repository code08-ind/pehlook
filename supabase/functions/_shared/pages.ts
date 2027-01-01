import { z } from 'zod';
import { ProblemError } from './http.ts';

/** Lists are read from the newest. A cursor says where the last page ended, and is for us alone. */
export interface Page {
  limit: number;
  after: { at: string; id: string } | null;
}
export interface Paged<T> {
  items: T[];
  nextCursor: string | null;
}

// As the database writes it, with more digits than a Date can hold.
const written = z.iso.datetime({ offset: true }).regex(/^2[01]\d\d-.*\+00:00$/);
const place = z.tuple([written, z.uuid()]);

/** Reads `?limit=20&cursor=...` */
export function pageOf(req: Request): Page {
  const { searchParams } = new URL(req.url);
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .safeParse(searchParams.get('limit') ?? 20);
  const cursor = searchParams.get('cursor');
  if (!limit.success) throw new ProblemError('INVALID_REQUEST');
  if (cursor === null) return { limit: limit.data, after: null };
  try {
    const [at, id] = place.parse(JSON.parse(atob(cursor)));
    return { limit: limit.data, after: { at, id } };
  } catch {
    throw new ProblemError('INVALID_REQUEST');
  }
}

/** The filter for rows after the cursor. Use it with the same two columns in the order. */
export const afterCursor = (column: string, { at, id }: { at: string; id: string }) =>
  `${column}.lt."${at}",and(${column}.eq."${at}",id.lt.${id})`;

/** Ask for one row more than the limit: if it is there, so is another page. */
export function paged<Row extends { id: string }, T>(
  rows: Row[],
  { limit }: Page,
  when: (row: Row) => string,
  show: (row: Row) => T,
): Paged<T> {
  const last = rows.length > limit ? rows[limit - 1] : undefined;
  return {
    items: rows.slice(0, limit).map(show),
    nextCursor: last ? btoa(JSON.stringify([when(last), last.id])) : null,
  };
}
