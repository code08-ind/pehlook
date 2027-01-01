import type { Maker } from './work.ts';

const PICTURE = new URL('./test-picture.png', import.meta.url);

/** Gives the same marked picture for everything, free and at once. Only for building and testing. */
export const testMaker: Maker = {
  method: 'place',
  provider: 'test',
  model: 'test-picture',
  rules: 'test',
  inspect: (job) => Promise.resolve(job.photoKey || job.kind === 'ageing' ? null : 'PHOTO_MISSING'),
  make: async () => ({ bytes: await Deno.readFile(PICTURE), mimeType: 'image/png' }),
  judge: () => Promise.resolve({ passed: true, scores: {}, costMicroUsd: 0 }),
};
