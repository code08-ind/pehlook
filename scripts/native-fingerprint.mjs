// Prints a code that changes only when the native part of the Android app changes, such as a native
// library or app.json. android.sh uses it to skip builds that would give the same app.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import process from 'node:process';

const app = join(import.meta.dirname, '../apps/mobile');
// The tool comes with Expo, so its version always matches.
const expo = createRequire(createRequire(join(app, 'package.json')).resolve('expo/package.json'));
const { createFingerprintAsync, SourceSkips } = expo('@expo/fingerprint');

const { hash } = await createFingerprintAsync(app, {
  platforms: ['android'],
  // android/ is generated from the rest, and scripts in package.json are not part of the app.
  ignorePaths: ['android/**/*'],
  sourceSkips: SourceSkips.PackageJsonScriptsAll,
});
process.stdout.write(hash);
