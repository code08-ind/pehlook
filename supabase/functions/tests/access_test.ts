import { assertEquals } from '@std/assert';
import { handle, open } from '../_shared/http.ts';

Deno.test('an address finds its own route, with its named parts', async () => {
  const test = handle('test', {
    '/': { GET: open(() => 'root') },
    '/items/:id': { PUT: open(({ params }) => params) },
  });
  const ask = async (method: string, path: string) => {
    const res = await test(new Request(`http://x${path}`, { method }));
    const { code, ...rest } = await res.json().then((body) => Object(body));
    return [res.status, code ?? JSON.stringify(rest)];
  };
  assertEquals((await ask('GET', '/test'))[0], 200);
  assertEquals((await ask('GET', '/test/'))[0], 200);
  assertEquals(await ask('PUT', '/test/items/7'), [200, '{"id":"7"}']);
  assertEquals(await ask('GET', '/test/items/7'), [405, 'WRONG_METHOD']);
  assertEquals(await ask('PUT', '/test/items'), [404, 'NOT_FOUND']);
  assertEquals(await ask('PUT', '/test/items/7/more'), [404, 'NOT_FOUND']);
});

Deno.test(
  'every function says who may call it, and its settings leave the check to it',
  async () => {
    const config = await Deno.readTextFile(new URL('../../config.jsonc', import.meta.url));
    for await (const { name, isDirectory } of Deno.readDir(new URL('..', import.meta.url))) {
      if (!isDirectory || name.startsWith('_') || name === 'tests') continue;
      const code = await Deno.readTextFile(new URL(`../${name}/index.ts`, import.meta.url));
      assertEquals(code.includes(`handle('${name}'`), true, `${name} uses handle`);
      assertEquals(config.includes(`"${name}": { "verify_jwt": false }`), true, name);
    }
  },
);
