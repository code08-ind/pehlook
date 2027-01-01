import { assertEquals } from '@std/assert';
import { asService } from './local.ts';

/** Adds a row as a shop's own tools will, and returns its ID. */
export async function add(table: string, row: Record<string, unknown>): Promise<string> {
  const id = crypto.randomUUID();
  const { status, body } = await asService('POST', table, { id, ...row });
  if (status !== 201) throw new Error(`${table}: ${JSON.stringify(body)}`);
  return id;
}
export const random = (letters: string, length: number) =>
  Array.from({ length }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
/** A new barcode each time, with its right last digit. */
export function newBarcode() {
  const start = '890' + random('0123456789', 9);
  const sum = [...start].reduce((all, digit, i) => all + Number(digit) * (i % 2 ? 3 : 1), 0);
  return start + ((10 - (sum % 10)) % 10);
}

/** A sofa in a shop, with a QR tag and a barcode. */
export async function aShopItem({ shop = 'verified', visibility = 'public' } = {}) {
  const shopId = await add('shops', { name: 'Asha Furniture', city: 'Jaipur', status: shop });
  const productId = await add('products', {
    product_group: 'furniture',
    name: 'Cane Sofa',
    brand: 'Asha',
    visibility,
    created_by_shop_id: shopId,
  });
  const variantId = await add('product_variants', { product_id: productId, label: 'Green' });
  const url = `https://shop.example/${productId}`;
  const offerId = await add('offers', {
    variant_id: variantId,
    shop_id: shopId,
    price_paise: 2999900,
    stock_status: 'in_stock',
    url,
  });
  await add('product_facts', {
    product_id: productId,
    fact_key: 'width_mm',
    value_number: 2100,
    unit: 'mm',
    source: 'maker',
    trust: 'confirmed',
  });
  const barcode = newBarcode();
  await add('product_identifiers', { variant_id: variantId, scheme: 'gtin', value: `0${barcode}` });
  const tag = random('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 12);
  const made = await asService('POST', 'qr_tags', { code: tag, offer_id: offerId });
  assertEquals(made.status, 201);
  return { shopId, productId, variantId, offerId, url, barcode, tag };
}
