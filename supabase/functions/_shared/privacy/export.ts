import { strToU8, zipSync, type Zippable } from 'fflate';
import { db } from '../db.ts';
import { deleteFile, readFile, saveFile } from '../media/files.ts';
import { MAX_PICTURE_BYTES } from '../media/schemas.ts';

interface Part {
  id: string;
  key: string;
  data: object | null;
  photos: { id: string; kind: string; key: string; mimeType: string }[];
}
const ENDINGS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

/** Makes the next ZIP file of an export. False when there is none left to make. */
export async function makeExportPart(request: string): Promise<boolean> {
  const { data } = await db().rpc('next_export_part', { p_request: request }).throwOnError();
  const part = data as Part | null;
  if (!part) return false;

  const files: Zippable = {};
  if (part.data) files['data.json'] = strToU8(JSON.stringify(part.data, null, 2));
  for (const { id, kind, key, mimeType } of part.photos) {
    const bytes = await readFile(key, MAX_PICTURE_BYTES);
    // Photos are small already: packing them again would only take time.
    if (bytes) files[`photos/${kind}-${id}.${ENDINGS[mimeType] ?? 'bin'}`] = [bytes, { level: 0 }];
  }
  const zip = new Uint8Array(zipSync(files));
  await saveFile(part.key, zip, 'application/zip');
  const { data: kept } = await db()
    .rpc('finish_export_part', { p_part: part.id, p_key: part.key, p_size: zip.length })
    .throwOnError();
  if (!kept) await deleteFile(part.key);
  return true;
}
