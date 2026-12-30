import { createApiClient } from '@pehlook/api-client';
import { Logo } from '@pehlook/design-system/web';
import { translator } from '@pehlook/i18n';
import { requestLocale } from './locale';

async function serviceIsUp(locale: string): Promise<boolean> {
  const api = createApiClient({ baseUrl: process.env.API_URL ?? 'http://localhost:4000', locale });
  try {
    const { data } = await api.GET('/v1/health', {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    return data?.status === 'ok';
  } catch {
    return false;
  }
}

export default async function OpeningPage() {
  const locale = await requestLocale();
  const t = translator(locale);
  const up = await serviceIsUp(locale);
  return (
    <main className="opening">
      <Logo size={96} />
      <h1>{t('app.name')}</h1>
      <p>{t('app.tagline')}</p>
      <p role="status">{t(up ? 'service.ok' : 'service.down')}</p>
    </main>
  );
}
