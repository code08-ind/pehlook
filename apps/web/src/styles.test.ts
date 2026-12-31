import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the style sheets take every colour from the tokens', () => {
  const files = globSync('src/**/*.css');
  expect(files.length).toBeGreaterThan(1);
  for (const file of files) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const raw = css.match(
      /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|lab|lch)\(|:[^;{}]*\b(white|black)\b(?!-)[^;{}]*;/gi,
    );
    expect(raw?.filter((found) => !/var\(--[\w-]*(white|black)/.test(found)) ?? [], file).toEqual(
      [],
    );
  }
});
