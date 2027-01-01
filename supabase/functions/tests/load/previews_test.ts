// Runs by itself, after the live tests: a worker in one of those would take these previews.
import { assertEquals } from '@std/assert';
import * as shape from '../../../../packages/shared/src/answers.ts';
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
