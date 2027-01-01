import { z } from 'zod';

/** Dates that are well formed can still be ones the database refuses, such as the year 0. */
const from = (first: string, last: string) => (time: string) => time >= first && time <= last;

/** A day, such as of a purchase. */
export const day = z.iso.date().refine(from('1900-01-01', '2199-12-31'));

/** A moment with its time zone, turned into UTC. */
export const moment = z.iso
  .datetime({ offset: true })
  .transform((time) => new Date(time).toISOString())
  .refine(from('2000', '2200'));
