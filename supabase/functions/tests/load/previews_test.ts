// Runs by itself, after the live tests: a worker in one of those would take these previews.
import { assertEquals, assertNotEquals } from '@std/assert';
import postgres from 'postgres';
import * as shape from '../../../../packages/shared/src/answers.ts';
import { anAdult, databaseUrl } from '../live/local.ts';
import { allPages, aShopper, send, wish } from '../live/people.ts';

Deno.test(
  'previews and credits keep their shapes, and cancelled previews are not listed',
  async () => {
    const person = await aShopper();
    const made = [];
    for (let i = 0; i < 3; i++)
      made.push((await send('POST', 'previews', person, wish(person))).body.id);
    await send('POST', `previews/${made[0]}/cancel`, person);
    const all = await allPages('previews', person, shape.previewHistory, 1);
    assertEquals(
      all.map(({ id }) => id),
      [made[2], made[1]],
    );
    assertEquals(
      all[0]!.products.map(({ name }) => name),
      ['Glasses'],
    );
    shape.credits.parse((await send('GET', 'credits', person)).body);
    for (const id of made.slice(1)) await send('POST', `previews/${id}/cancel`, person);
  },
);

Deno.test('a preview in every state has the promised shape', async () => {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const person = await aShopper();
    const states = [
      'queued',
      'checking_input',
      'generating',
      'checking_output',
      'ready',
      'declined',
      'failed',
    ];
    for (const status of states) {
      await sql`INSERT INTO previews (user_id, kind, status, decline_reason, completed_at, quality_rules_version)
        VALUES (${person.id}, 'person', ${status}, 'NOT_ACCURATE', now(), '1')`;
    }
    const all = await allPages('previews', person, shape.previewHistory, 3);
    assertEquals(all.map(({ status }) => String(status)).sort(), [...states].sort());
  } finally {
    await sql.end();
  }
});

Deno.test('a page of 100 says that there is more', async () => {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const person = await anAdult();
    await sql`INSERT INTO scans (user_id, method, status, scanned_at)
      SELECT ${person.id}, 'manual', 'confirmed', now() - n * interval '1 minute' FROM generate_series(1, 101) n`;
    const first = shape.scanHistory.parse((await send('GET', 'scans?limit=100', person)).body);
    assertEquals(first.items.length, 100);
    assertNotEquals(first.nextCursor, null);
    assertEquals((await allPages('scans', person, shape.scanHistory, 100)).length, 101);

    // And 200 photos on one page all have their links.
    await sql`WITH photos AS (INSERT INTO media_assets (owner_user_id, kind, storage_key, mime_type, status)
        SELECT ${person.id}, 'product', 'kept/' || gen_random_uuid(), 'image/jpeg', 'ready' FROM generate_series(1, 200) RETURNING id),
      numbered AS (SELECT id, row_number() OVER () AS n FROM photos)
      INSERT INTO owned_items (user_id, product_group, name, photo_media_id, bill_media_id)
      SELECT ${person.id}, 'decor', 'Thing', a.id, b.id FROM numbered a JOIN numbered b ON b.n = a.n + 100`;
    const owned = shape.ownedItems.parse((await send('GET', 'owned-items?limit=100', person)).body);
    assertEquals(owned.items.filter(({ photo, bill }) => photo && bill).length, 100);
  } finally {
    await sql.end();
  }
});
