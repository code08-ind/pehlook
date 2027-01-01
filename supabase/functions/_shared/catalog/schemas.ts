import { z } from 'zod';
import type { Offer } from '../shops/tags.ts';
import { facts } from './facts.ts';

export const GROUPS = [
  'clothing',
  'jewellery',
  'wearable',
  'furniture',
  'kitchen',
  'decor',
  'appliance',
  'vehicle',
  'surface',
  'shop_fitting',
  'other',
] as const;

/** `POST /scans` */
export const newScan = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal('qr'), code: z.string().min(1).max(4000) }),
  z.strictObject({ method: z.literal('barcode'), code: z.string().min(1).max(100) }),
  z.strictObject({ method: z.literal('photo'), mediaId: z.uuid() }),
  z.strictObject({ method: z.literal('link'), url: z.url({ protocol: /^https?$/ }).max(2000) }),
]);
export type NewScan = z.infer<typeof newScan>;

/** `POST /products`, and the `item` that ends a scan. */
export const newItem = z.strictObject({
  name: z.string().trim().min(1).max(120),
  group: z.enum(GROUPS),
  brand: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().min(1).max(500).optional(),
  photos: z
    .array(
      z.strictObject({
        mediaId: z.uuid(),
        view: z.enum(['front', 'back', 'side', 'detail', 'flat', 'label']).default('front'),
      }),
    )
    .max(6)
    .refine((all) => new Set(all.map(({ mediaId }) => mediaId)).size === all.length)
    .optional(),
  facts: facts.optional(),
  /** As seen on the price tag. */
  pricePaise: z.int().min(0).max(1e12).optional(),
});
export type NewItem = z.infer<typeof newItem>;

/** `POST /scans/{id}/confirm`: one of the candidates, or a new item. */
export const choice = z.union([
  z.strictObject({ variantId: z.uuid() }),
  z.strictObject({ item: newItem }),
]);
export type Choice = z.infer<typeof choice>;

export interface Link {
  url: string;
  expiresAt: string;
}

/** A variant as a scan or a tag shows it. */
export interface Found {
  productId: string;
  variantId: string;
  name: string;
  brand: string | null;
  group: string;
  label: string;
  photo: Link | null;
}

export interface Draft {
  name: string | null;
  brand: string | null;
  modelNumber: string | null;
  group: string;
  facts: { key: string; value: unknown; unit: string | null; trust: string; source: string }[];
}

export interface Scan {
  id: string;
  method: string;
  status: string;
  product: Found | null;
  offer: Offer | null;
  candidates: Found[];
  /** What AI read from the photo. Everything in it needs "please check". */
  draft: Draft | null;
  pricePaise: number | null;
  scannedAt: string;
}

export interface Product {
  id: string;
  name: string;
  brand: string | null;
  group: string;
  description: string | null;
  /** True for the person's own item, whose facts they may change. */
  mine: boolean;
  photos: (Link & { variantId: string | null; view: string })[];
  variants: { id: string; label: string; colour: string | null; size: string | null }[];
  facts: {
    key: string;
    variantId: string | null;
    value: number | string | null;
    unit: string | null;
    trust: string;
    source: string;
    observedAt: string;
  }[];
}
