import { adult } from '../_shared/auth.ts';
import { choice, newScan } from '../_shared/catalog/schemas.ts';
import { confirmScan, readScan, scanItem } from '../_shared/catalog/service.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';

Deno.serve(
  handle('scans', {
    '/': {
      POST: adult(
        async ({ req, person }) =>
          new Created(await scanItem(person.id, retryKey(req), await readBody(req, newScan))),
      ),
    },
    '/:id': { GET: adult(({ params, person }) => readScan(person.id, idOf(params.id))) },
    '/:id/confirm': {
      POST: adult(async ({ req, params, person }) =>
        confirmScan(person.id, idOf(params.id), await readBody(req, choice)),
      ),
    },
  }),
);
