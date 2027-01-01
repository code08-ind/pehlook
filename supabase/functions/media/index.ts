import { adult } from '../_shared/auth.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';
import { newPhoto } from '../_shared/media/schemas.ts';
import { askUpload, completeUpload, deletePhoto, readPhoto } from '../_shared/media/service.ts';

Deno.serve(
  handle('media', {
    '/': {
      POST: adult(
        async ({ req, person }) =>
          new Created(await askUpload(person.id, retryKey(req), await readBody(req, newPhoto))),
      ),
    },
    '/:id': {
      GET: adult(({ params, person }) => readPhoto(person.id, idOf(params.id))),
      DELETE: adult(({ params, person }) => deletePhoto(person.id, idOf(params.id))),
    },
    '/:id/complete': {
      POST: adult(({ params, person }) => completeUpload(person.id, idOf(params.id))),
    },
  }),
);
