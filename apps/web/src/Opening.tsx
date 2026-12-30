import { translator, type Locale } from '@pehlook/shared';
import { ServiceStatus } from './ServiceStatus';
import { Logo } from './ui';

export function Opening({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <main className="opening">
      <Logo size={96} />
      <h1>{t('app.name')}</h1>
      <p>{t('app.tagline')}</p>
      <ServiceStatus locale={locale} />
    </main>
  );
}
