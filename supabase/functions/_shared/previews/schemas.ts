import { z } from 'zod';
import type { Found, Link } from '../catalog/schemas.ts';

const id = z.uuid();
const share = z.number().min(0).max(1);
const item = z.strictObject({
  variantId: id,
  /** Where in the photo, from the top left corner, as a share of its width and height. */
  placement: z.strictObject({ x: share, y: share }).optional(),
});
const items = (least: number, most: number) => z.array(item).min(least).max(most);
const look = {
  light: z.enum(['daylight', 'tube_light', 'warm_evening', 'shade']).optional(),
  quality: z.literal('standard').optional(),
};
const options = z.strictObject(look).optional();

/** The shop's tag that the item was scanned from. Its shop may pay. */
const sponsorTag = z.string().max(4000).optional();

/** `POST /previews`. `occasion` comes with its invitations (P5-06). */
export const newPreview = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('person'),
    subjectMediaId: id,
    items: items(1, 1),
    sponsorTag,
    options,
  }),
  z.strictObject({
    kind: z.literal('outfit'),
    subjectMediaId: id,
    // Each item once: nobody wears the same shirt twice.
    items: items(2, 6).refine(
      (all) => new Set(all.map(({ variantId }) => variantId)).size === all.length,
    ),
    sponsorTag,
    options,
  }),
  z.strictObject({
    kind: z.literal('space'),
    spaceId: id,
    items: items(1, 6),
    sponsorTag,
    options,
  }),
  z.strictObject({
    kind: z.literal('surface'),
    spaceId: id,
    items: items(1, 1),
    sponsorTag,
    options,
  }),
  z.strictObject({
    kind: z.literal('redesign'),
    subjectMediaId: id,
    items: items(1, 1),
    sponsorTag,
    options,
  }),
  z.strictObject({
    kind: z.literal('fabric'),
    subjectMediaId: id,
    items: items(1, 1),
    sponsorTag,
    options: z.strictObject({ ...look, garment: z.string().regex(/^[a-z_]{2,40}$/) }),
  }),
  z.strictObject({
    kind: z.literal('ageing'),
    items: items(1, 1),
    sponsorTag,
    options: z.strictObject({ ...look, years: z.int().min(1).max(10) }),
  }),
]);
export type NewPreview = z.infer<typeof newPreview>;

export interface Preview {
  id: string;
  kind: string;
  status: string;
  /** Ask again after this long. Null once it has ended. */
  pollAfterMs: number | null;
  isAiGenerated: true;
  image: Link | null;
  items: {
    variantId: string;
    product: Found | null;
    trueScale: boolean;
    dimensions: Record<string, { value: number; trust: string; source: string }>;
  }[];
  guesses: unknown[];
  notices: string[];
  declineReason: string | null;
  /** True when a preview that ended without a picture was given back. */
  creditReturned: boolean;
  createdAt: string;
}

/** A preview in a list. */
export interface PastPreview {
  id: string;
  kind: string;
  status: string;
  image: Link | null;
  products: Found[];
  createdAt: string;
}
