import { pickLocale, type Locale } from '@pehlook/i18n';
import { headers } from 'next/headers';

export async function requestLocale(): Promise<Locale> {
  return pickLocale((await headers()).get('accept-language'));
}
