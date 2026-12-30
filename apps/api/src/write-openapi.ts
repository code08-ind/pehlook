import { writeFileSync } from 'node:fs';
import { createApp, createOpenApi } from './app.js';

const app = await createApp({ WEB_ORIGINS: [] }, { quiet: true });
const file = new URL('../../../packages/api-client/openapi.json', import.meta.url);
writeFileSync(file, `${JSON.stringify(createOpenApi(app), null, 2)}\n`);
await app.close();
