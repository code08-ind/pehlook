// Serves a finished build as plain files, as Cloudflare does: node serve.ts <folder> <port> [app]
// With `app`, an unknown address opens index.html, because the app finds its own screens.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const [folder = '', port, app] = process.argv.slice(2);
const root = resolve(folder);
if (!existsSync(join(root, 'index.html'))) throw new Error(`No build in ${root}`);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};
const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

createServer((request, response) => {
  const asked = join(
    root,
    normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)),
  );
  const found = [asked, `${asked}.html`, join(asked, 'index.html')].find(isFile);
  const file = found ?? join(root, app ? 'index.html' : '404.html');
  response.writeHead(found || app ? 200 : 404, {
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
  });
  createReadStream(file).pipe(response);
}).listen(Number(port), '127.0.0.1');
