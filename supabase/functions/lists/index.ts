import { adult } from '../_shared/auth.ts';
import {
  addList,
  changeList,
  deleteList,
  itemChanges,
  listChanges,
  newList,
  putItem,
  readList,
  readLists,
  removeItem,
} from '../_shared/decisions/lists.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';
import { pageOf } from '../_shared/pages.ts';

Deno.serve(
  handle('lists', {
    '/': {
      GET: adult(({ req, person }) => readLists(person.id, pageOf(req))),
      POST: adult(
        async ({ req, person }) =>
          new Created(await addList(person.id, retryKey(req), await readBody(req, newList))),
      ),
    },
    '/:id': {
      GET: adult(({ params, person }) => readList(person.id, idOf(params.id))),
      PATCH: adult(async ({ req, params, person }) =>
        changeList(person.id, idOf(params.id), await readBody(req, listChanges)),
      ),
      DELETE: adult(({ params, person }) => deleteList(person.id, idOf(params.id))),
    },
    '/:id/items/:variantId': {
      PUT: adult(async ({ req, params, person }) =>
        putItem(
          person.id,
          idOf(params.id),
          idOf(params.variantId),
          await readBody(req, itemChanges),
        ),
      ),
      DELETE: adult(({ params, person }) =>
        removeItem(person.id, idOf(params.id), idOf(params.variantId)),
      ),
    },
  }),
);
