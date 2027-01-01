import { adult } from '../_shared/auth.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';
import { pageOf } from '../_shared/pages.ts';
import { newPreview } from '../_shared/previews/schemas.ts';
import {
  askPreview,
  cancelPreview,
  deletePreview,
  readPreview,
  readPreviews,
} from '../_shared/previews/service.ts';

Deno.serve(
  handle('previews', {
    '/': {
      GET: adult(({ req, person }) => readPreviews(person.id, pageOf(req))),
      // 202: accepted, and made later by a worker.
      POST: adult(
        async ({ req, person }) =>
          new Created(
            await askPreview(person.id, retryKey(req), await readBody(req, newPreview)),
            202,
          ),
      ),
    },
    '/:id': {
      GET: adult(({ params, person }) => readPreview(person.id, idOf(params.id))),
      DELETE: adult(({ params, person }) => deletePreview(person.id, idOf(params.id))),
    },
    '/:id/cancel': {
      POST: adult(({ params, person }) => cancelPreview(person.id, idOf(params.id))),
    },
  }),
);
