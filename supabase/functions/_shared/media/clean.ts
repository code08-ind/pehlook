/**
 * Takes everything out of a photo that is not the picture: place, time, phone, names, comments,
 * hidden pictures and film. It copies only the parts it knows, so an unknown part is never kept.
 * The picture is not opened or saved again, so it loses no quality.
 *
 * Two things stay, because without them the picture would look wrong: which way up it is, and its
 * colour profile.
 */
export interface Clean {
  bytes: Uint8Array<ArrayBuffer>;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';
  /** As a person sees it, after turning. */
  width: number;
  height: number;
}

class Unreadable extends Error {}

/** Returns null for a file that is damaged, cut short, or not one of the four kinds. */
export function clean(file: Uint8Array): Clean | null {
  try {
    const found = jpeg(file) ?? png(file) ?? webp(file) ?? heic(file);
    return found && found.width > 0 && found.height > 0 ? found : null;
  } catch (error) {
    // RangeError: the file points past its own end.
    if (error instanceof Unreadable || error instanceof RangeError) return null;
    throw error;
  }
}

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** A part of the file, which must be there in full. */
function part(bytes: Uint8Array, from: number, to: number) {
  if (from > to || to > bytes.length) throw new Unreadable();
  return bytes.subarray(from, to);
}

const textAt = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.subarray(at, at + length));

function join(parts: Uint8Array[]) {
  const all = new Uint8Array(parts.reduce((size, { length }) => size + length, 0));
  let at = 0;
  for (const piece of parts) {
    all.set(piece, at);
    at += piece.length;
  }
  return all;
}

// Which way up: 1 is as saved, 2 to 8 are turned or mirrored, and from 5 the sides change places.

/** Reads only the turn from a TIFF block, which is how all kinds keep their camera details. */
function turnIn(tiff: Uint8Array): number {
  try {
    const view = viewOf(tiff);
    const little = view.getUint16(0) === 0x4949;
    const first = view.getUint32(4, little);
    for (let i = 0; i < view.getUint16(first, little); i++) {
      const entry = first + 2 + i * 12;
      if (view.getUint16(entry, little) !== 0x0112) continue;
      const turn = view.getUint16(entry + 8, little);
      return turn >= 1 && turn <= 8 ? turn : 1;
    }
  } catch (error) {
    // Damaged details are thrown away like the others. The picture may still be fine.
    if (!(error instanceof RangeError)) throw error;
  }
  return 1;
}

/** A new TIFF block that says the turn and nothing else. */
// prettier-ignore
const tiffWith = (turn: number) => new Uint8Array([
  0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0,
]);

const turned = (turn: number, width: number, height: number) =>
  turn >= 5 ? { width: height, height: width } : { width, height };

const EXIF = new TextEncoder().encode('Exif\0\0');

function jpeg(file: Uint8Array): Clean | undefined {
  if (file[0] !== 0xff || file[1] !== 0xd8) return;
  const view = viewOf(file);
  const kept: Uint8Array[] = [];
  let [turn, width, height, scans, at] = [1, 0, 0, 0, 2];
  for (;;) {
    if (view.getUint8(at) !== 0xff) throw new Unreadable();
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The end. What follows is not the picture: some phones put a film there, with its own place.
    if (marker === 0xd9) break;
    const size = view.getUint16(at + 2);
    if (size < 2) throw new Unreadable();
    const end = at + 2 + size;
    const segment = part(file, at, end);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)];
    if (marker === 0xe1 && textAt(segment, 4, 6) === 'Exif\0\0')
      turn = turnIn(segment.subarray(10));
    const isPicture = (marker >= 0xc0 && marker <= 0xcf) || (marker >= 0xda && marker <= 0xdd);
    const isColour =
      (marker === 0xe2 && textAt(segment, 4, 12) === 'ICC_PROFILE\0') ||
      (marker === 0xee && textAt(segment, 4, 5) === 'Adobe');
    if (isPicture || isColour) kept.push(segment);
    at = end;
    if (marker !== 0xda) continue;

    // The picture itself, up to the next marker that is not part of it.
    scans++;
    for (;;) {
      at = file.indexOf(0xff, at);
      if (at < 0) throw new Unreadable();
      const next = view.getUint8(at + 1);
      if (next === 0 || (next >= 0xd0 && next <= 0xd7)) at += 2;
      else if (next === 0xff) at++;
      else break;
    }
    kept.push(part(file, end, at));
  }
  if (!scans) throw new Unreadable();
  const tiff = tiffWith(turn);
  const size = 2 + EXIF.length + tiff.length;
  return {
    bytes: join([
      new Uint8Array([0xff, 0xd8]),
      ...(turn > 1 ? [new Uint8Array([0xff, 0xe1, size >> 8, size & 255]), EXIF, tiff] : []),
      ...kept,
      new Uint8Array([0xff, 0xd9]),
    ]),
    mimeType: 'image/jpeg',
    ...turned(turn, width, height),
  };
}

const PNG_KEPT = [
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'cHRM',
  'gAMA',
  'iCCP',
  'sBIT',
  'sRGB',
  'cICP',
];

function png(file: Uint8Array): Clean | undefined {
  if (textAt(file, 0, 8) !== '\x89PNG\r\n\x1a\n') return;
  const view = viewOf(file);
  const kept: Uint8Array[] = [];
  let [turn, at, type, pictures] = [1, 8, '', 0];
  while (type !== 'IEND') {
    const end = at + 12 + view.getUint32(at);
    type = textAt(file, at + 4, 4);
    const chunk = part(file, at, end);
    if (type === 'eXIf') turn = turnIn(chunk.subarray(8, -4));
    if (type === 'IDAT') pictures++;
    if (PNG_KEPT.includes(type)) kept.push(chunk);
    at = end;
  }
  const header = kept[0];
  if (!header || textAt(header, 4, 4) !== 'IHDR' || header.length !== 25 || !pictures) {
    throw new Unreadable();
  }
  const said = viewOf(header);
  return {
    bytes: join([
      file.subarray(0, 8),
      header,
      ...(turn > 1 ? [pngChunk('eXIf', tiffWith(turn))] : []),
      ...kept.slice(1),
    ]),
    mimeType: 'image/png',
    ...turned(turn, said.getUint32(8), said.getUint32(12)),
  };
}

function pngChunk(type: string, body: Uint8Array) {
  const chunk = join([new Uint8Array(4), new TextEncoder().encode(type), body, new Uint8Array(4)]);
  const view = viewOf(chunk);
  view.setUint32(0, body.length);
  let sum = ~0;
  for (const byte of chunk.subarray(4, -4)) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(chunk.length - 4, ~sum >>> 0);
  return chunk;
}

function webp(file: Uint8Array): Clean | undefined {
  if (textAt(file, 0, 4) !== 'RIFF' || textAt(file, 8, 4) !== 'WEBP') return;
  const view = viewOf(file);
  const end = 8 + view.getUint32(4, true);
  const chunks = new Map<string, Uint8Array>();
  for (let at = 12; at < end;) {
    const size = view.getUint32(at + 4, true);
    const type = textAt(file, at, 4);
    // Each part starts at an even place. A missing last filler is forgiven.
    const whole = new Uint8Array(8 + size + (size % 2));
    whole.set(part(file, at, at + 8 + size));
    if (!chunks.has(type)) chunks.set(type, whole);
    at += whole.length;
  }
  const picture = chunks.get('VP8 ') ?? chunks.get('VP8L');
  // A moving picture has no single one.
  if (!picture || chunks.has('ANIM')) throw new Unreadable();
  const said = viewOf(picture);
  let width, height;
  if (chunks.has('VP8 ')) {
    if (said.getUint8(11) !== 0x9d || said.getUint16(12) !== 0x012a) throw new Unreadable();
    [width, height] = [said.getUint16(14, true) & 0x3fff, said.getUint16(16, true) & 0x3fff];
  } else {
    if (said.getUint8(8) !== 0x2f) throw new Unreadable();
    const bits = said.getUint32(9, true);
    [width, height] = [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }

  const details = chunks.get('EXIF')?.subarray(8);
  const turn = details
    ? turnIn(textAt(details, 0, 6) === 'Exif\0\0' ? details.subarray(6) : details)
    : 1;
  const kept: Uint8Array[] = [];
  const extended = chunks.get('VP8X');
  if (extended) {
    const header = part(extended, 0, 18).slice();
    // Colour profile 0x20 and see-through 0x10 may stay. Details 0x08, XMP 0x04 and film 0x02 go.
    header[8] = (header[8]! & 0x30) | (turn > 1 ? 0x08 : 0);
    header.fill(0, 9, 12);
    kept.push(header);
    for (const type of ['ICCP', 'ALPH']) if (chunks.has(type)) kept.push(chunks.get(type)!);
  }
  kept.push(picture);
  if (extended && turn > 1) {
    const tiff = tiffWith(turn);
    kept.push(
      join([new TextEncoder().encode('EXIF'), new Uint8Array([tiff.length, 0, 0, 0]), tiff]),
    );
  }
  const bytes = join([file.slice(0, 12), ...kept]);
  viewOf(bytes).setUint32(4, bytes.length - 8, true);
  return { bytes, mimeType: 'image/webp', ...turned(extended ? turn : 1, width, height) };
}

// HEIC is a tree of boxes, and its pictures are found by their distance from the start of the file.
// So nothing is moved here: what must go is filled with zeros.

interface Box {
  type: string;
  at: number;
  /** Where its contents start. */
  body: number;
  end: number;
}

function boxes(file: Uint8Array, from: number, to: number): Box[] {
  const view = viewOf(file);
  const found: Box[] = [];
  for (let at = from; at < to;) {
    let size = view.getUint32(at);
    let body = at + 8;
    if (size === 1) {
      size = view.getUint32(at + 8) * 2 ** 32 + view.getUint32(at + 12);
      body = at + 16;
    } else if (size === 0) size = to - at;
    const end = at + size;
    if (end < body || end > to) throw new Unreadable();
    found.push({ type: textAt(file, at + 4, 4), at, body, end });
    at = end;
  }
  return found;
}

/** Pictures, their tiles, and how tiles and layers go together. */
const HEIC_ITEMS = ['hvc1', 'grid', 'iden', 'iovl', 'tmap'];
const HEIC_META = ['hdlr', 'pitm', 'iinf', 'iloc', 'iref', 'iprp', 'idat', 'dinf', 'grpl'];

function heic(file: Uint8Array): Clean | undefined {
  if (textAt(file, 4, 4) !== 'ftyp') return;
  if (!['heic', 'heix', 'heim', 'heis', 'mif1'].includes(textAt(file, 8, 4))) return;
  const top = boxes(file, 0, file.length);
  const meta = top.find(({ type }) => type === 'meta');
  if (!meta) throw new Unreadable();
  const inside = boxes(file, meta.body + 4, meta.end);
  const one = (type: string) => {
    const box = inside.find((other) => other.type === type);
    if (!box) throw new Unreadable();
    return box;
  };

  const bytes = file.slice();
  const blank = ({ at, body, end }: Box) => {
    bytes.set(new TextEncoder().encode('free'), at + 4);
    bytes.fill(0, body, end);
  };
  const idat = inside.find(({ type }) => type === 'idat');
  const stores = [...top.filter(({ type }) => type === 'mdat'), ...(idat ? [idat] : [])];
  for (const box of top) if (!['ftyp', 'meta', 'mdat'].includes(box.type)) blank(box);
  for (const box of inside) if (!HEIC_META.includes(box.type)) blank(box);
  for (const { body, end } of stores) bytes.fill(0, body, end);

  // Put back only what belongs to a picture.
  const pictures = heicPictures(file, one('iinf'));
  if (!pictures.size) throw new Unreadable();
  for (const { item, from, to, inIdat } of heicPlaces(file, one('iloc'), idat)) {
    if (!pictures.has(item)) continue;
    const held = stores.some(
      (box) => (box === idat) === inIdat && from >= box.body && to <= box.end,
    );
    if (!held || from >= to) throw new Unreadable();
    bytes.set(file.subarray(from, to), from);
  }

  // The size of the whole picture is the largest: the others are tiles and small copies.
  const view = viewOf(file);
  const all = boxes(file, one('iprp').body, one('iprp').end).find(({ type }) => type === 'ipco');
  if (!all) throw new Unreadable();
  let [width, height, sideways] = [0, 0, false];
  for (const box of boxes(file, all.body, all.end)) {
    if (box.type === 'udes' || box.type === 'uuid') blank(box);
    if (box.type === 'irot') sideways = view.getUint8(box.body) % 2 === 1;
    if (box.type !== 'ispe') continue;
    const [w, h] = [view.getUint32(box.body + 4), view.getUint32(box.body + 8)];
    if (w * h > width * height) [width, height] = [w, h];
  }
  return { bytes, mimeType: 'image/heic', ...turned(sideways ? 6 : 1, width, height) };
}

/** The numbers of the items that are pictures. */
function heicPictures(file: Uint8Array, iinf: Box) {
  const view = viewOf(file);
  const pictures = new Set<number>();
  const start = iinf.body + (view.getUint8(iinf.body) === 0 ? 6 : 8);
  for (const { type, body } of boxes(file, start, iinf.end)) {
    const version = view.getUint8(body);
    if (type !== 'infe' || version < 2) throw new Unreadable();
    const wide = version > 2;
    const item = wide ? view.getUint32(body + 4) : view.getUint16(body + 4);
    if (HEIC_ITEMS.includes(textAt(file, body + (wide ? 10 : 8), 4))) pictures.add(item);
  }
  return pictures;
}

/** Where each item's bytes are. */
function heicPlaces(file: Uint8Array, iloc: Box, idat: Box | undefined) {
  const view = viewOf(file);
  const version = view.getUint8(iloc.body);
  let at = iloc.body + 4;
  const read = (size: number) => {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + view.getUint8(at++);
    if (at > iloc.end) throw new Unreadable();
    return value;
  };
  const sizes = [read(1), read(1)];
  const [offsetSize, lengthSize] = [sizes[0]! >> 4, sizes[0]! & 15];
  const [baseSize, indexSize] = [sizes[1]! >> 4, version ? sizes[1]! & 15 : 0];
  const places: { item: number; from: number; to: number; inIdat: boolean }[] = [];
  for (let left = read(version === 2 ? 4 : 2); left > 0; left--) {
    const item = read(version === 2 ? 4 : 2);
    const method = version ? read(2) & 15 : 0;
    const elsewhere = read(2);
    const base = read(baseSize);
    if (method > 1 || elsewhere || (method === 1 && !idat)) throw new Unreadable();
    for (let extents = read(2); extents > 0; extents--) {
      read(indexSize);
      const from = (method ? idat!.body : 0) + base + read(offsetSize);
      places.push({ item, from, to: from + read(lengthSize), inIdat: method === 1 });
    }
  }
  return places;
}
