import { writeFileSync } from 'node:fs';
import { tokensCss } from './css.js';

writeFileSync(new URL('../tokens.css', import.meta.url), tokensCss());
