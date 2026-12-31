import { account } from '../_shared/auth.ts';
import { handle, readBody } from '../_shared/http.ts';
import { readMe, saveMe } from '../_shared/identity/repository.ts';
import { changes } from '../_shared/identity/schemas.ts';

Deno.serve(
  handle('me', {
    '/': {
      GET: account(({ person }) => readMe(person.id)),
      PATCH: account(async ({ req, person }) => {
        await saveMe(person.id, await readBody(req, changes));
        return readMe(person.id);
      }),
    },
  }),
);
