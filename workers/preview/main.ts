// Makes previews with the test picture, until it is stopped: pnpm worker
import './local.ts';
import { logError } from '../../supabase/functions/_shared/http.ts';
import { testMaker } from './test-maker.ts';
import { takeJob, work } from './work.ts';

/** A test can make it slow, to have time to kill it. */
const slowMs = Number(Deno.args[0] ?? 0);
const maker = {
  ...testMaker,
  async make(...job: Parameters<typeof testMaker.make>) {
    console.log('making');
    await new Promise((done) => setTimeout(done, slowMs));
    return testMaker.make(...job);
  },
};

console.log('waiting for previews');
for (;;) {
  try {
    const job = await takeJob();
    if (job) console.log(await work(job, maker));
    else await new Promise((done) => setTimeout(done, 1000));
  } catch (error) {
    logError('preview-worker', error);
    await new Promise((done) => setTimeout(done, 5000));
  }
}
