import { adult } from '../_shared/auth.ts';
import { factChanges } from '../_shared/catalog/facts.ts';
import { newItem } from '../_shared/catalog/schemas.ts';
import { addItem, changeFacts, readProduct } from '../_shared/catalog/service.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';

Deno.serve(
  handle('products', {
    '/': {
      POST: adult(
        async ({ req, person }) =>
          new Created(await addItem(person.id, retryKey(req), await readBody(req, newItem))),
      ),
    },
    '/:id': { GET: adult(({ params, person }) => readProduct(person.id, idOf(params.id))) },
    '/:id/facts': {
      PATCH: adult(async ({ req, params, person }) =>
        changeFacts(person.id, idOf(params.id), (await readBody(req, factChanges)).facts),
      ),
    },
  }),
);
