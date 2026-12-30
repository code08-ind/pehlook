import { pickLocale, translator } from '@pehlook/shared';

export const locale = pickLocale(Intl.DateTimeFormat().resolvedOptions().locale);
export const t = translator(locale);
