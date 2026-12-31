import { z } from 'zod';

const word = z.string().trim().min(1).max(40);
const name = z.string().regex(/^[a-z][a-zA-Z0-9]{0,29}$/);
const atMost = (count: number) => (value: object) => Object.keys(value).length <= count;

/** `PATCH /me`. Only what is named changes, and a name this version doesn't know is refused. */
export const changes = z
  .strictObject({
    displayName: z.string().trim().min(1).max(60),
    locale: z.enum(['en-IN', 'hi-IN']),
    // A declaration can be made, not taken back.
    adult: z.literal(true),
    profile: z
      .strictObject({
        heightMm: z.int().min(500).max(2600).nullable(),
        householdSize: z.int().min(1).max(50).nullable(),
        sizes: z.record(name, word).refine(atMost(20)),
        stylePreferences: z.record(name, z.union([word, z.array(word).max(20)])).refine(atMost(20)),
      })
      .partial(),
  })
  .partial();
export type Changes = z.infer<typeof changes>;

export interface Me {
  id: string;
  email: string;
  displayName: string | null;
  locale: string;
  adult: boolean;
  profile: {
    heightMm: number | null;
    householdSize: number | null;
    sizes: Record<string, string>;
    stylePreferences: Record<string, string | string[]>;
  };
}
