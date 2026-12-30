import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages, pickLocale, translator } from './index.js';

test('every message has text in both languages', () => {
  for (const locale of ['en', 'hi'] as const) {
    for (const [key, text] of Object.entries(messages[locale])) {
      assert.ok(text.trim(), `${locale} ${key} is empty`);
    }
  }
});

test('picks the preferred supported language', () => {
  assert.equal(pickLocale('hi-IN'), 'hi');
  assert.equal(pickLocale('en;q=0.5, hi;q=0.9'), 'hi');
  assert.equal(pickLocale('ta-IN, en-IN;q=0.8, hi;q=0.7'), 'en');
  assert.equal(pickLocale('hi;q=0, en'), 'en');
  assert.equal(pickLocale(undefined), 'en');
  assert.equal(translator('en')('app.name'), 'Pehlook');
});
