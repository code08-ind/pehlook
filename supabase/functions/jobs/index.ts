import { db, setting } from '../_shared/db.ts';
import { handle, logError, open, ProblemError } from '../_shared/http.ts';
import { deleteAccount } from '../_shared/privacy/account.ts';
import { makeExportPart } from '../_shared/privacy/export.ts';
import { deleteDueFiles } from '../_shared/privacy/files.ts';

/** A call stops taking new work after this, well before the 150 seconds a function may run. */
const WORK_MS = 60_000;
/** A hosted function gets 2 seconds of processor time, and a ZIP file takes up to a quarter of one. */
const PARTS_A_CALL = 4;

interface Work {
  id: string;
  kind: 'export' | 'delete_account';
  userId: string;
}
const digest = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Only the database's timer knows the secret. The comparison takes as long for any wrong one. */
async function onlyTimer(req: Request) {
  const [given, wanted] = await Promise.all([
    digest(req.headers.get('x-jobs-secret') ?? ''),
    digest(setting('JOBS_SECRET')),
  ]);
  if (given.reduce((wrong, byte, i) => wrong | (byte ^ wanted[i]!), 0)) {
    throw new ProblemError('FORBIDDEN');
  }
}

Deno.serve(
  handle('jobs', {
    '/privacy': {
      POST: open(async ({ req }) => {
        await onlyTimer(req);
        const until = Date.now() + WORK_MS;
        const done = { accounts: 0, exportParts: 0, failed: 0, files: 0 };
        while (Date.now() < until && done.exportParts < PARTS_A_CALL) {
          const { data } = await db().rpc('take_data_request').throwOnError();
          const request = data as Work | null;
          if (!request) break;
          try {
            if (request.kind === 'delete_account') {
              await deleteAccount(request.id, request.userId);
              done.accounts++;
            } else if (await makeExportPart(request.id)) done.exportParts++;
          } catch (error) {
            // It comes back in 5 minutes. The others go on.
            logError('jobs', error);
            done.failed++;
          }
        }
        done.files = await deleteDueFiles(until);
        if (done.exportParts === PARTS_A_CALL) await db().rpc('call_jobs').throwOnError();
        return done;
      }),
    },
  }),
);
