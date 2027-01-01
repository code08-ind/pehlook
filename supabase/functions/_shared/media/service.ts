import { ProblemError } from '../http.ts';
import { clean } from './clean.ts';
import { deleteFile, readFile, saveFile, uploadLink, viewLink } from './files.ts';
import {
  countUpload,
  findPhoto,
  finishUpload,
  markDeleted,
  rejectUpload,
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
  const wait = await countUpload(userId, UPLOADS_AN_HOUR);
  if (wait > 0) throw new ProblemError('TOO_MANY_REQUESTS', wait);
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
  try {
    await saveFile(key, photo.bytes, photo.mimeType);
    finished = await finishUpload(userId, id, key, photo);
  } finally {
    if (!finished) await deleteFile(key);
  }
  await deleteFile(arrival(id));
  return shown(await theirs(userId, id));
}

export async function readPhoto(userId: string, id: string): Promise<Photo> {
  return shown(await theirs(userId, id));
}

/** Asking again is fine, and tries again to delete files that could not be deleted before. */
export async function deletePhoto(userId: string, id: string) {
  const key = await markDeleted(userId, id);
  if (!key) throw new ProblemError('NOT_FOUND');
  await Promise.all([deleteFile(key), deleteFile(arrival(id))]);
  return { id, status: 'deleted' };
}
