import en from '../i18n/en.json';
import hi from '../i18n/hi.json';

export type Locale = 'en' | 'hi';
export type MessageKey = keyof typeof en;

/** The Hindi is a draft. A native speaker must check it before launch. */
export const messages: Record<Locale, Record<MessageKey, string>> = { en, hi };

export type Translate = (key: MessageKey) => string;

export function translator(locale: Locale): Translate {
  return (key) => messages[locale][key];
}

/** Picks Hindi or English from an Accept-Language header or a phone's language tag. */
export function pickLocale(languages: string | null | undefined): Locale {
  const ranked = (languages ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...options] = part.trim().toLowerCase().split(';');
      const quality = options.map((o) => o.trim()).find((o) => o.startsWith('q='));
      return { language: tag.split('-')[0], q: quality ? Number(quality.slice(2)) : 1 };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q);
  return ranked.find(({ language }) => language === 'hi' || language === 'en')?.language === 'hi'
    ? 'hi'
    : 'en';
}
