import { handle } from '../_shared/http.ts';

Deno.serve(handle('health', { GET: () => ({ status: 'ok', time: new Date().toISOString() }) }));
