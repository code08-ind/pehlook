import { expect, test } from 'vitest';
import { messages, pickLocale, translator } from './i18n';

const keys = Object.keys(messages.en) as (keyof typeof messages.en)[];

test('every Hindi message is written in Hindi, not left in English', () => {
  // The name of the app stays as it is.
  const english = keys.filter((key) => key !== 'app.name' && !/[ऀ-ॿ]/.test(messages.hi[key]));
  expect(english).toEqual([]);
});

test('no message has stray spaces', () => {
  const stray = keys.flatMap((key) =>
    (['en', 'hi'] as const)
      .filter((locale) => messages[locale][key] !== messages[locale][key].trim())
      .map((locale) => `${locale} ${key}`),
  );
  expect(stray).toEqual([]);
});

test('other languages of India get English, and Hindi is found however it is written', () => {
  for (const tag of ['ta-IN', 'bn', 'mr-IN', '', '*', null]) expect(pickLocale(tag)).toBe('en');
  for (const tag of ['hi', 'HI-in', ' hi-IN ', 'ta-IN, hi']) expect(pickLocale(tag)).toBe('hi');
  expect(translator('hi')('app.tryAgain')).toBe(messages.hi['app.tryAgain']);
});
