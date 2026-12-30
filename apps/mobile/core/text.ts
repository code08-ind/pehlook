import { pickLocale, translator } from '@pehlook/i18n';

export const locale = pickLocale(Intl.DateTimeFormat().resolvedOptions().locale);
export const t = translator(locale);
