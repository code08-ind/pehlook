import { account, adult } from '../_shared/auth.ts';
import { Created, handle, idOf, readBody, retryKey } from '../_shared/http.ts';
import {
  agreement,
  giveConsent,
  purposeOf,
  readConsents,
  withdrawConsent,
} from '../_shared/identity/consents.ts';
import { readMe, saveMe } from '../_shared/identity/repository.ts';
import { changes } from '../_shared/identity/schemas.ts';
import { askRequest, newRequest, readRequest } from '../_shared/privacy/requests.ts';

Deno.serve(
  handle('me', {
    '/': {
      GET: account(({ person }) => readMe(person.id)),
      PATCH: account(async ({ req, person }) => {
        await saveMe(person.id, await readBody(req, changes));
        return readMe(person.id);
      }),
    },
    // Also for somebody who has not declared to be an adult: it is their data.
    '/data-requests': {
      POST: account(
        async ({ req, person }) =>
          new Created(
            await askRequest(person.id, retryKey(req), await readBody(req, newRequest)),
            202,
          ),
      ),
    },
    '/data-requests/:id': {
      GET: account(({ params, person }) => readRequest(person.id, idOf(params.id))),
    },
    '/consents': { GET: adult(({ person }) => readConsents(person.id)) },
    '/consents/:purpose': {
      PUT: adult(async ({ req, params, person }) => {
        const purpose = purposeOf(params.purpose);
        await giveConsent(person.id, purpose, (await readBody(req, agreement)).policyVersion);
        return readConsents(person.id);
      }),
      DELETE: adult(async ({ params, person }) => {
        await withdrawConsent(person.id, purposeOf(params.purpose));
        return readConsents(person.id);
      }),
    },
  }),
);
