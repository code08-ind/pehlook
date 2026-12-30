import { expect, test } from 'vitest';
import { messages, pickLocale, translator } from './i18n';

test('every message has text in both languages', () => {
  expect(Object.keys(messages.hi)).toEqual(Object.keys(messages.en));
  for (const text of [...Object.values(messages.en), ...Object.values(messages.hi)]) {
    expect(text.trim()).not.toBe('');
  }
});

test('picks the preferred supported language', () => {
  expect(pickLocale('hi-IN')).toBe('hi');
  expect(pickLocale('en;q=0.5, hi;q=0.9')).toBe('hi');
  expect(pickLocale('ta-IN, en-IN;q=0.8, hi;q=0.7')).toBe('en');
  expect(pickLocale('hi;q=0, en')).toBe('en');
  expect(pickLocale(undefined)).toBe('en');
  expect(translator('en')('app.name')).toBe('Pehlook');
});
