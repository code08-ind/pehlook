import { z } from 'zod';

/**
 * What the functions answer, for the apps to rely on. Strict: a field that is missing, new or of
 * another kind fails the contract tests, so neither side changes alone.
 */
const id = z.uuid();
const time = z.iso.datetime();
const day = z.iso.date();
const paise = z.int().min(0);
const count = z.int().min(0);
const trust = z.enum(['measured', 'confirmed', 'estimated', 'unknown']);
const group = z.enum([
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
]);

const pageOf = <T extends z.ZodType>(item: T) =>
  z.strictObject({ items: z.array(item), nextCursor: z.string().nullable() });

/** A private photo. The address stops working after `expiresAt`. */
export const link = z.strictObject({ url: z.url(), expiresAt: time });
export const product = z.strictObject({
  productId: id,
  variantId: id,
  name: z.string(),
  brand: z.string().nullable(),
  group,
  label: z.string(),
  photo: link.nullable(),
});
export const shop = z.strictObject({ id, name: z.string(), city: z.string().nullable() });
export const offer = z.strictObject({
  id,
  pricePaise: paise.nullable(),
  stock: z.string(),
  checkedAt: time,
  shop: shop.nullable(),
  onlineSeller: z.string().nullable(),
});
export const deleted = z.strictObject({ id, status: z.literal('deleted') });

/** `GET /scans` */
export const scanHistory = pageOf(
  z.strictObject({
    id,
    method: z.enum(['qr', 'barcode', 'photo', 'link', 'manual']),
    status: z.enum(['confirmed', 'needs_choice']),
    product: product.nullable(),
    shop: shop.nullable(),
    pricePaise: paise.nullable(),
    scannedAt: time,
  }),
);

/** `GET /previews` */
export const previewHistory = pageOf(
  z.strictObject({
    id,
    kind: z.string(),
    status: z.enum([
      'queued',
      'checking_input',
      'generating',
      'checking_output',
      'ready',
      'declined',
      'failed',
    ]),
    image: link.nullable(),
    products: z.array(product),
    createdAt: time,
  }),
);

/** `GET /credits` */
export const credits = z.strictObject({
  freeLeft: count,
  paidLeft: count,
  freeResetsAt: time,
  history: pageOf(
    z.strictObject({
      id,
      change: z.int(),
      bucket: z.enum(['free', 'paid']),
      reason: z.string(),
      previewId: id.nullable(),
      createdAt: time,
    }),
  ),
});

const listStart = {
  id,
  name: z.string(),
  kind: z.enum(['favourites', 'shortlist', 'wedding_kit', 'home_kit']),
  budgetPaise: paise.nullable(),
  createdAt: time,
  totalPaise: paise,
  withoutPrice: count,
};
/** `GET /lists` */
export const lists = pageOf(z.strictObject({ ...listStart, items: count }));
/** One list, which is also the answer to every change of it. */
export const list = z.strictObject({
  ...listStart,
  items: z.array(
    z.strictObject({
      variantId: id,
      product: product.nullable(),
      offer: offer.nullable(),
      previewId: id.nullable(),
      section: z.string().nullable(),
      state: z.enum(['considering', 'rejected', 'bought']),
      boughtAt: time.nullable(),
      addedAt: time,
      pricePaise: paise.nullable(),
      priceFrom: z.enum(['offer', 'scan']).nullable(),
    }),
  ),
  warnings: z.array(
    z.discriminatedUnion('code', [
      z.strictObject({ code: z.literal('OVER_BUDGET'), overByPaise: z.int().min(1) }),
      z.strictObject({
        code: z.literal('ALREADY_OWNED'),
        variantId: id,
        ownedItem: z.strictObject({ id, name: z.string() }),
      }),
      z.strictObject({
        code: z.literal('DOES_NOT_FIT'),
        variantId: id,
        checkId: id,
        checkKind: z.string(),
        marginMm: z.int().nullable(),
      }),
    ]),
  ),
});

/** Something a person owns. */
export const ownedItem = z.strictObject({
  id,
  name: z.string(),
  group,
  variantId: id.nullable(),
  facts: z.array(
    z.strictObject({
      key: z.string(),
      value: z.union([z.number(), z.string()]),
      unit: z.string().nullable(),
      source: z.string(),
      trust,
    }),
  ),
  photo: link.nullable(),
  bill: link.nullable(),
  purchasedOn: day.nullable(),
  warrantyEndsOn: day.nullable(),
  createdAt: time,
});
/** `GET /owned-items` */
export const ownedItems = pageOf(ownedItem);

/** `DELETE /media/{id}` */
export const photoDeleted = z.strictObject({
  id,
  status: z.literal('deleted'),
  previewsDeleted: count,
});
/** `POST /me/data-requests` and `GET /me/data-requests/{id}` */
export const dataRequest = z.strictObject({
  id,
  kind: z.enum(['export', 'delete_account']),
  status: z.enum(['open', 'running', 'done', 'failed']),
  requestedAt: time,
  completedAt: time.nullable(),
  availableUntil: time.nullable(),
  files: z.array(
    z.strictObject({ name: z.string(), byteSize: count, url: z.url(), expiresAt: time }),
  ),
});

export type ScanHistory = z.infer<typeof scanHistory>;
export type PreviewHistory = z.infer<typeof previewHistory>;
export type Credits = z.infer<typeof credits>;
export type Lists = z.infer<typeof lists>;
export type List = z.infer<typeof list>;
export type OwnedItem = z.infer<typeof ownedItem>;
export type DataRequest = z.infer<typeof dataRequest>;
