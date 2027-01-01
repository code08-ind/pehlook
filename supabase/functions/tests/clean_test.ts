import { assert, assertEquals } from '@std/assert';
import { clean } from '../_shared/media/clean.ts';

// Made by macOS and libwebp: 96 by 64, turned on its side, with a place (GPS), a phone's name and
// a city inside, and the Display P3 colour profile.
const photo = (kind: string) =>
  Deno.readFileSync(new URL(`./photos/phone.${kind}`, import.meta.url));
const KINDS = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
/** One letter for each byte. TextDecoder's latin1 would change some of them. */
const text = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('');
const join = (...parts: (Uint8Array | string)[]) => {
  const all = parts.map((part) =>
    typeof part === 'string' ? new TextEncoder().encode(part) : part,
  );
  return new Uint8Array(all.flatMap((part) => [...part]));
};
/** The block that camera details start with. Its one entry may only be the turn. */
const TURN_ONLY = '4d4d002a000000080001011200030000000100060000' + '00000000';
/** Where the place is in a TIFF block: entry 0x8825, in the byte order the samples use. */
const PLACE = '\x88\x25\x00\x04';

for (const [kind, mimeType] of Object.entries(KINDS)) {
  Deno.test(`${kind}: place, phone and city go, and the picture, its turn and colours stay`, () => {
    const before = text(photo(kind));
    assert(before.includes('SecretPhone') && before.includes(PLACE), 'the sample has them');
    const found = clean(photo(kind));
    assert(found);
    assertEquals([found.mimeType, found.width, found.height], [mimeType, 64, 96]);
    const after = text(found.bytes);
    for (const word of ['Secret', 'xmp', 'photoshop', PLACE]) assert(!after.includes(word), word);
    // In a HEIC file the turn is part of the picture, so no details are needed.
    if (kind === 'heic') assert(after.includes('irot'));
    else assert(found.bytes.toHex().includes(TURN_ONLY));
    assert(/ICC_PROFILE|iCCP|ICCP|colrprof/.test(after), 'colour profile');
  });

  Deno.test(`${kind}: cleaning twice changes nothing more`, () => {
    const once = clean(photo(kind))!;
    assertEquals(clean(once.bytes), once);
  });

  Deno.test(`${kind}: a file cut short is refused, and a damaged one never breaks`, () => {
    const whole = photo(kind);
    for (let size = 0; size < whole.length - 1; size += 7) {
      assertEquals(clean(whole.subarray(0, size)), null, `${size} bytes`);
    }
    for (let at = 0; at < whole.length; at++) {
      for (const change of [0x01, 0x80, 0xff]) {
        const damaged = whole.slice();
        damaged[at]! ^= change;
        clean(damaged);
      }
    }
  });
}

Deno.test('what a phone hides after the picture goes, such as a film', () => {
  for (const kind of ['jpg', 'png', 'webp']) {
    const found = clean(join(photo(kind), 'ftypmp42 +26.9124+075.7873/'));
    assertEquals(found, clean(photo(kind)), kind);
  }
  const film = join(new Uint8Array([0, 0, 0, 27]), 'mpvd', '+26.9124+075.7873/', '.');
  const found = clean(join(photo('heic'), film));
  assert(found && !text(found.bytes).includes('26.9124'));
});

Deno.test('comments and unknown parts of a JPEG go', () => {
  const whole = photo('jpg');
  for (const marker of [0xfe, 0xe0, 0xe2, 0xed, 0xef, 0xf0]) {
    const segment = join(new Uint8Array([0xff, marker, 0, 8]), 'Jaipur');
    const found = clean(join(whole.subarray(0, 2), segment, whole.subarray(2)));
    assertEquals(found, clean(whole), marker.toString(16));
  }
});

Deno.test('other files are not photos', () => {
  for (const file of [
    '',
    'GIF89a',
    '%PDF-1.7',
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
    '\0',
  ]) {
    assertEquals(clean(join(file)), null);
  }
});

Deno.test('the largest photo is cleaned fast enough for a function', () => {
  const whole = photo('jpg');
  const large = new Uint8Array(15 * 1024 * 1024);
  // More picture data, as worst case full of the byte that has to be looked at twice.
  for (let at = 0; at < large.length; at += 2) large[at] = 0xff;
  const file = join(whole.subarray(0, -2));
  const all = new Uint8Array(file.length + large.length + 2);
  all.set(file);
  all.set(large, file.length);
  all.set([0xff, 0xd9], all.length - 2);
  const started = performance.now();
  assert(clean(all));
  assert(performance.now() - started < 1000);
});
