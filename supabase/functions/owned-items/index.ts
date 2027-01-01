import { adult } from '../_shared/auth.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';
import { pageOf } from '../_shared/pages.ts';
import {
  addOwned,
  changeOwned,
  deleteOwned,
  newOwned,
  ownedChanges,
  readOwned,
} from '../_shared/spaces/owned.ts';

Deno.serve(
  handle('owned-items', {
    '/': {
      GET: adult(({ req, person }) => readOwned(person.id, pageOf(req))),
      POST: adult(
        async ({ req, person }) =>
          new Created(await addOwned(person.id, retryKey(req), await readBody(req, newOwned))),
      ),
    },
    '/:id': {
      PATCH: adult(async ({ req, params, person }) =>
        changeOwned(person.id, idOf(params.id), await readBody(req, ownedChanges)),
      ),
      DELETE: adult(({ params, person }) => deleteOwned(person.id, idOf(params.id))),
    },
  }),
);
