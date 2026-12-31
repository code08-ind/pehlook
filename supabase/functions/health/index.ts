import { handle, open } from '../_shared/http.ts';

Deno.serve(
  handle('health', {
    '/': { GET: open(() => ({ status: 'ok', time: new Date().toISOString() })) },
  }),
);
