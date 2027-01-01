import { adult } from '../_shared/auth.ts';
import { readCredits } from '../_shared/billing/credits.ts';
import { handle } from '../_shared/http.ts';
import { pageOf } from '../_shared/pages.ts';

Deno.serve(
  handle('credits', {
    '/': { GET: adult(({ req, person }) => readCredits(person.id, pageOf(req))) },
  }),
);
