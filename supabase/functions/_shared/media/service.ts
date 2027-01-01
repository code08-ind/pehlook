import { ProblemError } from '../http.ts';
import { countNew } from '../identity/repository.ts';
import { deleteFiles } from '../privacy/files.ts';
import { clean } from './clean.ts';
import { deleteFile, readFile, saveFile, uploadLink, viewLink } from './files.ts';
import {
  expectFile,
  findPhoto,
  findReady,
  finishUpload,
  previewsOf,
  rejectUpload,
  removePhoto,
  type Row,
  startUpload,
} from './repository.ts';
import { MAX_BYTES, type NewPhoto, type Photo } from './schemas.ts';

const UPLOAD_SECONDS = 600;
const VIEW_SECONDS = 300;
const UPLOADS_AN_HOUR = 60;

/**
 * A photo as it came from the phone, with its location still inside. It is never shown to anyone.
 * In R2 a rule on `new/` deletes what is older than a day.
 */
const arrival = (id: string) => `new/${id}`;

function isOver({ status, expires_at }: Row) {
  return status === 'deleted' || (expires_at !== null && Date.parse(expires_at) <= Date.now());
}

async function theirs(userId: string, id: string): Promise<Row> {
  const row = await findPhoto(userId, id);
  if (!row || isOver(row)) throw new ProblemError('NOT_FOUND');
  return row;
}

async function shown(row: Row): Promise<Photo> {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    widthPx: row.width_px,
    heightPx: row.height_px,
    view: row.status === 'ready' ? await viewLink(row.storage_key, VIEW_SECONDS) : null,
  };
}

export async function askUpload(userId: string, key: string, photo: NewPhoto) {
  await countNew(userId, key, 'upload', UPLOADS_AN_HOUR, '1 hour');
  const { id, status } = await theirs(userId, await startUpload(userId, key, photo));
  // A new link for a photo that has arrived would only leave a file behind.
  if (status !== 'pending') throw new ProblemError('WRONG_STATE');
  return {
    id,
    status,
    upload: await uploadLink(arrival(id), photo.mimeType, photo.byteSize, UPLOAD_SECONDS),
  };
}

/** Saves a copy with nothing but the picture in it, and throws the one that came away. */
export async function completeUpload(userId: string, id: string): Promise<Photo> {
  const row = await theirs(userId, id);
  if (row.status === 'ready') return shown(row);
  if (row.status === 'rejected') throw new ProblemError('PHOTO_UNREADABLE');

  const file = await readFile(arrival(id), MAX_BYTES);
  if (!file) {
    // Not here yet, or another request has just finished it.
    const now = await theirs(userId, id);
    if (now.status === 'ready') return shown(now);
    throw new ProblemError('WRONG_STATE');
  }
  const photo = clean(file);
  if (!photo) {
    await rejectUpload(userId, id);
    await deleteFile(arrival(id));
    throw new ProblemError('PHOTO_UNREADABLE');
  }

  // Each try has its own name, so one that loses can't delete the file of the one that won.
  const key = `kept/${crypto.randomUUID()}`;
  let finished = false;
  await expectFile(key);
  try {
    await saveFile(key, photo.bytes, photo.mimeType);
    finished = await finishUpload(userId, id, key, photo);
  } finally {
    if (!finished) await deleteFile(key);
  }
  await deleteFile(arrival(id));
  return shown(await theirs(userId, id));
}

/** `previewCount` is for the question before deleting: "this photo and the 3 previews made from it". */
export async function readPhoto(
  userId: string,
  id: string,
): Promise<Photo & { previewCount: number }> {
  const row = await theirs(userId, id);
  return { ...(await shown(row)), previewCount: await previewsOf(userId, id) };
}

/** A person's own ready photo, for a step that reads what is on it. */
export async function openPhoto(userId: string, id: string, kind: string) {
  const row = await theirs(userId, id);
  if (row.kind !== kind) throw new ProblemError('NOT_FOUND');
  if (row.status !== 'ready') throw new ProblemError('WRONG_STATE');
  const bytes = await readFile(row.storage_key, MAX_BYTES);
  if (!bytes) throw new ProblemError('NOT_FOUND');
  return { bytes, mimeType: row.mime_type };
}

/** View links by ID. The caller has checked that the person may see what the photos belong to. */
export async function photoLinks(ids: string[]) {
  const rows = ids.length ? await findReady(ids) : [];
  return new Map(
    await Promise.all(
      rows
        .filter((row) => !isOver(row))
        .map(async (row) => [row.id, await viewLink(row.storage_key, VIEW_SECONDS)] as const),
    ),
  );
}

/** With the previews made from it. Asking again is fine. What can't be deleted now is, within the hour. */
export async function deletePhoto(userId: string, id: string) {
  const { files, previews } = await removePhoto(userId, id);
  await deleteFiles(files);
  return { id, status: 'deleted', previewsDeleted: previews };
}
