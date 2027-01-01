import { db } from '../db.ts';
import { logError } from '../http.ts';
import { deleteFile } from '../media/files.ts';

const AT_ONCE = 20;
const BATCH = 500;

/** Deletes files, some at a time. Returns those that are gone: one that fails doesn't stop the rest. */
export async function deleteFiles(keys: string[]): Promise<string[]> {
  const left = [...keys];
  const gone: string[] = [];
  const worker = async () => {
    for (let key = left.pop(); key !== undefined; key = left.pop()) {
      try {
        await deleteFile(key);
        gone.push(key);
      } catch (error) {
        logError('delete-files', error);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return gone;
}

/** Deletes the files that the database says nobody needs, until none is left or time is up. */
export async function deleteDueFiles(until: number): Promise<number> {
  let count = 0;
  while (Date.now() < until) {
    const { data } = await db().rpc('take_due_files', { p_limit: BATCH }).throwOnError();
    const keys = data as string[];
    if (!keys.length) break;
    const gone = await deleteFiles(keys);
    await db().rpc('files_deleted', { p_keys: gone }).throwOnError();
    count += gone.length;
  }
  return count;
}
