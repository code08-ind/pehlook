import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

/** The rules in CLAUDE.md that eslint.config.js guards. No browser is needed. */
const root = fileURLToPath(new URL('../../../', import.meta.url));

// ESLint cannot be loaded by the test runner, so it runs in a Node of its own.
const script = `
  import { ESLint } from 'eslint';
  const [file, codes] = JSON.parse(process.argv[1]);
  const eslint = new ESLint();
  const results = [];
  for (const code of codes) {
    const [result] = await eslint.lintText(code, { filePath: file });
    results.push(result.messages.map((m) => (m.fatal ? 'fatal' : m.ruleId)));
  }
  console.log(JSON.stringify(results));
`;

/** For each piece of code, the rules of this kind that it breaks. */
function broken(file: string, codes: string[]) {
  const out = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', script, JSON.stringify([file, codes])],
    { cwd: root, encoding: 'utf8' },
  );
  return (JSON.parse(out) as string[][]).map((rules, i) => {
    expect(rules, codes[i]).not.toContain('fatal');
    return { code: codes[i], refused: rules.some((rule) => rule.includes('restricted')) };
  });
}

const all = (codes: string[], refused: boolean) => codes.map((code) => ({ code, refused }));

const screen = (body: string) => `export const Part = (p: { on: boolean }) => ${body};\n`;

for (const [app, file] of [
  ['mobile', 'apps/mobile/src/ui/sample.tsx'],
  ['web', 'apps/web/src/ui/sample.tsx'],
]) {
  test(`${app}: raw colours are refused`, () => {
    const codes = [
      "export const a = '#FF0000';",
      "export const a = 'rgba(0, 0, 0, 0.5)';",
      'export const a = `1px solid #fff`;',
      "export const a = { backgroundColor: 'white' };",
      "export const a = { fill: 'rebeccapurple', color: 'darkred' };",
      screen('<i color="black" />'),
    ];
    expect(broken(file!, codes)).toEqual(all(codes, true));
  });

  test(`${app}: words typed into a screen are refused`, () => {
    const codes = [
      screen('<p>Hello</p>'),
      screen('<p>नमस्ते</p>'),
      screen("<p>{'Hello'}</p>"),
      screen("<p>{p.on ? 'Yes' : null}</p>"),
      screen("<p>{p.on && 'Yes'}</p>"),
      screen("<p>{p.on ? (p.on ? 'Yes' : null) : null}</p>"),
      screen('<p>{`Hello ${p.on}`}</p>'),
      screen('<i aria-label="Close" />'),
      screen("<i accessibilityLabel={p.on ? 'Open' : undefined} />"),
      screen('<i placeholder={`Type here`} />'),
      screen('<i label="Price" />'),
    ];
    expect(broken(file!, codes)).toEqual(all(codes, true));
  });

  test(`${app}: tokens, translations and names that are not words are allowed`, () => {
    const codes = [
      screen('<p className="ph-card" role="status">{p.on ? t(\'app.name\') : null}</p>'),
      screen("<p>{p.on === ('down' as unknown) && <b />}</p>"),
      screen("<p>{'₹'} {12} – </p>"),
      "export const a = { backgroundColor: 'transparent', color: color.glass.ink };",
    ];
    expect(broken(file!, codes)).toEqual(all(codes, false));
  });
}

test('the check rules use no network, database or other outside code', () => {
  const file = 'packages/shared/src/checks/sample.ts';
  const codes = [
    "import a from 'node:fs';\nexport const b = a;",
    "import a from '../api';\nexport const b = a;",
    "import a from './../api';\nexport const b = a;",
    "import a from 'zod';\nexport const b = a;",
    "export * from '../api';",
    "export const a = () => fetch('/x');",
    "export const a = () => new WebSocket('ws://x');",
    'export const a = process.env;',
    'export const a = globalThis;',
    "export const a = require('fs');",
    "export const a = () => import('./trust');",
  ];
  expect(broken(file, codes)).toEqual(all(codes, true));
  const beside = ["import { a } from './trust';\nexport const b = a;"];
  expect(broken(file, beside)).toEqual(all(beside, false));
});
