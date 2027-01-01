import { readTag } from '../_shared/catalog/service.ts';
import { handle, open } from '../_shared/http.ts';

Deno.serve(handle('tags', { '/:code': { GET: open(({ params }) => readTag(params.code)) } }));
