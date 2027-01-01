/**
 * A barcode in its one saved form, 14 digits, or null if it can't name one product.
 *
 * Numbers that start with 2 are given out by shops themselves, for loose or weighed goods. Two shops
 * use the same one for different things, so a match would be wrong without anyone noticing.
 */
export function gtinOf(code: string): string | null {
  const digits = code.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return null;
  const gtin = digits.padStart(14, '0');
  // The last digit checks the others, and catches a badly read code.
  const sum = [...gtin].reduce((all, digit, i) => all + Number(digit) * (i % 2 ? 1 : 3), 0);
  if (sum % 10 !== 0 || /^(02|002|004|000000[02])/.test(gtin)) return null;
  return gtin;
}

/**
 * The tag's code from what a QR holds: the code itself or an address that ends in `/t/<code>`.
 * Null for anything else, such as a payment QR, which is not kept or logged.
 */
export function tagOf(text: string): string | null {
  return (
    /^(?:https:\/\/[^/?#\s]+\/t\/)?([A-Za-z0-9]{10,40})\/?(?:[?#]\S*)?$/.exec(text.trim())?.[1] ??
    null
  );
}
