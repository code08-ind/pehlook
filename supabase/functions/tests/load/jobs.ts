// What the journey and preview tests share: a worker, the timer and the database.
import { assertEquals } from '@std/assert';
import postgres from 'postgres';
import '../../../../workers/preview/local.ts';
import { testMaker } from '../../../../workers/preview/test-maker.ts';
import { type Job, takeJob, work } from '../../../../workers/preview/work.ts';
import { call, databaseUrl } from '../live/local.ts';

export async function withDatabase(run: (sql: postgres.Sql) => Promise<void>) {
  const sql = postgres(databaseUrl, { max: 3 });
  try {
    await run(sql);
  } finally {
    await sql.end();
  }
}
/** The job of this preview. Jobs left behind by a test run that was stopped are finished first. */
export async function jobOf(id: string): Promise<Job> {
  for (let job = await takeJob(); job; job = await takeJob()) {
    if (job.id === id) return job;
    await work(job, testMaker);
  }
  throw new Error('The job is not in the queue');
}
/** What the timer does every 5 minutes. */
export async function runJobs(sql: postgres.Sql) {
  const [row] =
    await sql`SELECT decrypted_secret AS s FROM vault.decrypted_secrets WHERE name = 'jobs_secret'`;
  const headers = { 'x-jobs-secret': row!.s };
  assertEquals((await call('POST', '/functions/v1/jobs/privacy', { headers })).status, 200);
}
/** Until this is so: the real timer may be working on the same things at this moment. */
export async function until(so: () => Promise<boolean>, what: string) {
  for (let i = 0; i < 60; i++) {
    if (await so()) return;
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`Never happened: ${what}`);
}
/** One call makes only a few ZIP files, and others may be waiting before this one. */
export async function untilExported(sql: postgres.Sql, status: () => Promise<string>) {
  await until(async () => (await runJobs(sql), (await status()) === 'done'), 'the export is made');
}
/** Whether a link still opens. */
export const opens = async (url: string) => {
  const res = await fetch(url);
  await res.body?.cancel();
  return res.ok;
};
