// The whole of phase 3 as one person goes through it, from the first email to a deleted account.
// Once in English and once in Hindi: the emails are the only words the backend writes itself.
// Runs by itself, after the live tests: its worker and its jobs take whatever is waiting.
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import { strFromU8, unzipSync } from 'fflate';
import * as shape from '../../../../packages/shared/src/answers.ts';
import { testMaker } from '../../../../workers/preview/test-maker.ts';
import { work } from '../../../../workers/preview/work.ts';
import { call, lastMail, me, signIn, type SignedIn } from '../live/local.ts';
import { send } from '../live/people.ts';
import { aShopItem } from '../live/shop.ts';
import { jobOf, opens, runJobs, until, untilExported, withDatabase } from './jobs.ts';

const LANGUAGES = [
  { locale: 'en-IN', name: 'Asha Journey', goodbye: 'Your Pehlook account is deleted' },
  { locale: 'hi-IN', name: 'आशा यात्रा', goodbye: 'हटा दिया' },
];

async function aPhoto(person: SignedIn, kind: string): Promise<string> {
  const file = Deno.readFileSync(new URL('../photos/phone.jpg', import.meta.url));
  const body = { kind, mimeType: 'image/jpeg', byteSize: file.length };
  const { id, upload } = (await send('POST', 'media', person, body)).body;
  const sent = await fetch(upload.url, { method: 'PUT', headers: upload.headers, body: file });
  await sent.body?.cancel();
  assertEquals((await send('POST', `media/${id}/complete`, person)).status, 200);
  return id;
}

for (const { locale, name, goodbye } of LANGUAGES) {
  Deno.test(`from sign-in to a deleted account, in ${locale}`, () =>
    withDatabase(async (sql) => {
      // Sign in with the code from the email, declare to be an adult, and agree.
      const person = await signIn();
      assertEquals((await me('GET', person.token)).body.adult, false);
      assertEquals((await send('GET', 'lists', person)).body.code, 'ADULTS_ONLY');
      const account = await me('PATCH', person.token, { adult: true, locale, displayName: name });
      assertEquals([account.body.adult, account.body.locale], [true, locale]);
      const { policyVersion } = (await send('GET', 'me/consents', person)).body;
      await send('PUT', 'me/consents/preview_processing', person, { policyVersion });

      // A photo of themselves, and items by tag, barcode and hand.
      const photo = await aPhoto(person, 'person');
      const sofa = await aShopItem();
      const byTag = await send('POST', 'scans', person, { method: 'qr', code: sofa.tag });
      assertEquals(byTag.body.status, 'confirmed');
      const byBar = await send('POST', 'scans', person, { method: 'barcode', code: sofa.barcode });
      assertEquals(byBar.body.product.variantId, sofa.variantId);
      const glasses = (
        await send('POST', 'products', person, { name: 'Glasses', group: 'wearable' })
      ).body;
      const variant = glasses.variants[0].id;

      // A list over its budget, and something already at home with its bill.
      const list = (await send('POST', 'lists', person, { name, budgetPaise: 100 })).body.id;
      const added = shape.list.parse(
        (await send('PUT', `lists/${list}/items/${sofa.variantId}`, person, {})).body,
      );
      assertEquals(
        added.warnings.map(({ code }) => code),
        ['OVER_BUDGET'],
      );
      const billMediaId = await aPhoto(person, 'document');
      const thing = { name: 'Fan', group: 'appliance', billMediaId };
      assertEquals((await send('POST', 'owned-items', person, thing)).status, 201);

      // A preview, made by a worker, costs one free credit and is kept with the list.
      const wish = { kind: 'person', subjectMediaId: photo, items: [{ variantId: variant }] };
      const asked = await send('POST', 'previews', person, wish);
      assertEquals([asked.status, asked.body.creditsLeft], [202, 4]);
      const preview = asked.body.id;
      assertEquals(await work(await jobOf(preview), testMaker), 'ready');
      const made = (await send('GET', `previews/${preview}`, person)).body;
      assertEquals([made.status, made.isAiGenerated], ['ready', true]);
      assert(await opens(made.image.url));
      const kept = await send('PUT', `lists/${list}/items/${variant}`, person, {
        previewId: preview,
      });
      assertEquals(kept.status, 200);
      assertEquals(shape.credits.parse((await send('GET', 'credits', person)).body).freeLeft, 4);

      // An export holds all of it.
      const ask = { kind: 'export' };
      const request = (await send('POST', 'me/data-requests', person, ask)).body.id;
      const read = async () => (await send('GET', `me/data-requests/${request}`, person)).body;
      await untilExported(sql, async () => (await read()).status);
      const [zip] = shape.dataRequest.parse(await read()).files;
      const files = unzipSync(new Uint8Array(await (await fetch(zip!.url)).arrayBuffer()));
      assertEquals(
        Object.keys(files).filter((file) => file.startsWith('photos/')).length,
        3,
        'the photo, the bill and the preview',
      );
      const data = JSON.parse(strFromU8(files['data.json']!));
      assertEquals(
        [
          data.users.email,
          data.users.display_name,
          data.lists[0].name,
          data.owned_items[0].name,
          data.previews.length,
          data.scans.length,
          data.consents.length,
        ],
        [person.email, name, name, 'Fan', 1, 3, 1],
      );

      // One photo goes, with its preview and the export that holds a copy.
      const gone = (await send('DELETE', `media/${photo}`, person)).body;
      assertEquals(gone.previewsDeleted, 1);
      assertEquals((await send('GET', `previews/${preview}`, person)).status, 404);
      assertEquals(await opens(made.image.url), false);
      assertEquals((await read()).files, []);

      // Then the whole account.
      const deletion = await send('POST', 'me/data-requests', person, { kind: 'delete_account' });
      assertEquals(deletion.status, 202);
      assertEquals((await me('GET', person.token)).status, 401, 'signed out at once');
      const [{ keys } = { keys: [] }] = await sql`SELECT files_of_user(${person.id}) AS keys`;
      assert(keys.length > 0, 'the bill is still there');
      // What had begun has 3 minutes to end.
      await sql`UPDATE data_requests SET requested_at = now() - interval '4 minutes'
        WHERE id = ${deletion.body.id}`;
      await runJobs(sql);
      await until(
        async () => (await lastMail(person.email)).subject.includes(goodbye),
        'the last email',
      );
      assertStringIncludes(
        (await lastMail(person.email)).html,
        locale === 'hi-IN' ? '35' : 'delet',
      );
      const [row] =
        await sql`SELECT status, email, display_name FROM users WHERE id = ${person.id}`;
      assertEquals([row!.status, row!.email, row!.display_name], ['deleted', null, null]);
      const [left] = await sql`SELECT
        (SELECT count(*) FROM media_assets WHERE owner_user_id = ${person.id})
        + (SELECT count(*) FROM scans WHERE user_id = ${person.id})
        + (SELECT count(*) FROM lists WHERE user_id = ${person.id})
        + (SELECT count(*) FROM owned_items WHERE user_id = ${person.id})
        + (SELECT count(*) FROM credit_accounts WHERE user_id = ${person.id})
        + (SELECT count(*) FROM products WHERE id = ${glasses.id}) AS rows`;
      assertEquals(Number(left!.rows), 0);
      const renew = '/auth/v1/token?grant_type=refresh_token';
      const again = await call('POST', renew, { body: { refresh_token: person.refresh } });
      assertEquals(again.status, 400);

      // The same address starts again with nothing.
      const fresh = await signIn(person.email);
      assert(fresh.id !== person.id);
      assertEquals((await me('GET', fresh.token)).body.displayName, null);
      await me('PATCH', fresh.token, { adult: true });
      assertEquals((await send('GET', 'lists', fresh)).body.items, []);
    }),
  );
}
