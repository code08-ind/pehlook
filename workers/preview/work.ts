import { db } from '../../supabase/functions/_shared/db.ts';
import { logError } from '../../supabase/functions/_shared/http.ts';
import { clean } from '../../supabase/functions/_shared/media/clean.ts';
import { deleteFile, readFile, saveFile } from '../../supabase/functions/_shared/media/files.ts';

/** What `take_preview_job` gives, with what earlier workers already did. */
export interface Job {
  id: string;
  runKey: string;
  kind: string;
  options: Record<string, unknown>;
  photoKey: string | null;
  items: {
    variantId: string;
    name: string;
    group: string;
    placement: object;
    photoKeys: string[];
  }[];
  attempts: { id: string; passed: boolean | null }[];
}
export interface Picture {
  bytes: Uint8Array<ArrayBuffer>;
  mimeType: string;
}

/** Makes and judges pictures. Phase 2 chooses the real one. */
export interface Maker {
  method: 'place' | 'generate' | 'surface';
  provider: string;
  model: string;
  /** Which pass marks it uses. */
  rules: string;
  /** Why these photos can't be used, or null. */
  inspect(job: Job, signal: AbortSignal): Promise<string | null>;
  /** The picture, with the visible "AI preview" mark already in it. */
  make(job: Job, signal: AbortSignal): Promise<Picture>;
  judge(
    job: Job,
    picture: Picture,
    signal: AbortSignal,
  ): Promise<{ passed: boolean; scores: Record<string, number>; costMicroUsd: number }>;
}

/** The moments at which a test can stop a worker. */
export type Moment = 'taken' | 'begun' | 'made' | 'saved' | 'judged' | 'finished';
export type End = 'ready' | 'declined' | 'failed' | 'stopped';
interface Watch {
  at?: (moment: Moment) => void;
  /** How long to wait after a broken try, so that a tired provider gets a rest. */
  restMs?: number;
}

/** Well below the 3 minutes after which a silent worker counts as crashed. */
const TIME_LIMIT = 90_000;
const MAX_BYTES = 30 * 1024 * 1024;
const limit = () => AbortSignal.timeout(TIME_LIMIT);
/** A try's picture has the name of the try, so a later worker finds it without being told. */
const nameOf = (attempt: string) => `made/${attempt}`;

const call = async (name: string, values: object = {}) =>
  (await db().rpc(name, values).throwOnError()).data;

export const takeJob = (): Promise<Job | null> => call('take_preview_job');

const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;
/** The database no longer lets this worker go on: consent, another worker, or it has ended. */
const isRefusal = (error: unknown) => ['PH001', 'PH002'].includes(String(codeOf(error)));

/**
 * Does one job, from wherever an earlier worker left it. An error that it throws leaves the job in
 * the queue, where it comes back after 3 minutes, five times at most.
 */
export async function work(
  job: Job,
  maker: Maker,
  { at = () => {}, restMs = 2000 }: Watch = {},
): Promise<End> {
  const own = { p_id: job.id, p_run: job.runKey };
  const tries = [...job.attempts];
  const end = async (status: 'declined' | 'failed', reason: string | null = null) => {
    await call('end_preview', { ...own, p_status: status, p_reason: reason });
    return status;
  };
  try {
    at('taken');
    if (!tries.length) {
      // Consent may have been withdrawn since the job was taken, and this shows the photo to others.
      await call('check_preview', own);
      const reason = await maker.inspect(job, limit());
      if (reason) return await end('declined', reason);
    }
    for (;;) {
      let current = tries.at(-1);
      let picture: Picture | null = null;
      if (current && current.passed !== false) {
        // An earlier worker died here. If its picture is there, it was paid for and is used.
        const bytes = await readFile(nameOf(current.id), MAX_BYTES);
        const known = bytes && clean(bytes);
        if (known) picture = { bytes: new Uint8Array(bytes), mimeType: known.mimeType };
      }
      if (!picture) {
        const id: string | null = await call('begin_attempt', {
          ...own,
          p_method: maker.method,
          p_provider: maker.provider,
          p_model: maker.model,
        });
        if (!id) {
          // Three tries: either none was good enough, or none worked at all.
          const judged = tries.some(({ passed }) => passed === false);
          return judged ? await end('declined', 'NOT_ACCURATE') : await end('failed');
        }
        current = { id, passed: null };
        tries.push(current);
        at('begun');
        try {
          picture = await maker.make(job, limit());
        } catch (error) {
          if (error instanceof Stopped) throw error;
          logError('preview-worker', error);
          await new Promise((done) => setTimeout(done, restMs * tries.length));
          continue;
        }
        at('made');
        await saveFile(nameOf(id), picture.bytes, picture.mimeType);
        at('saved');
      }
      if (!current) continue;

      if (current.passed === null) {
        await call('continue_preview', { ...own, p_status: 'checking_output' });
        const { passed, scores, costMicroUsd } = await maker.judge(job, picture, limit());
        await call('judge_attempt', {
          ...own,
          p_attempt: current.id,
          p_passed: passed,
          p_scores: scores,
          p_cost: costMicroUsd,
        });
        current.passed = passed;
        at('judged');
      }
      if (!current.passed) {
        await deleteFile(nameOf(current.id));
        continue;
      }
      const size = clean(picture.bytes);
      if (!size) throw new Error('The picture cannot be read');
      await call('finish_preview', {
        ...own,
        p_attempt: current.id,
        p_picture: {
          mimeType: picture.mimeType,
          width: size.width,
          height: size.height,
          byteSize: picture.bytes.length,
        },
        p_guesses: [],
        p_rules: maker.rules,
      });
      at('finished');
      return 'ready';
    }
  } catch (error) {
    if (!isRefusal(error)) throw error;
    await forget(job.id, tries);
    return 'stopped';
  }
}

/** Thrown by tests in place of a real crash. Nothing may catch it and go on. */
export class Stopped extends Error {}

/**
 * Deletes the pictures of a cancelled preview. Only then: in any other state another worker may be
 * using the same pictures at this moment.
 */
async function forget(id: string, tries: { id: string }[]) {
  const { data } = await db()
    .from('previews')
    .select('status')
    .eq('id', id)
    .maybeSingle<{ status: string }>()
    .throwOnError();
  if (data && data.status !== 'cancelled') return;
  await Promise.all(tries.map((one) => deleteFile(nameOf(one.id))));
}
