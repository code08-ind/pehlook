import { translator, type Locale } from '@pehlook/shared';

const homes = [
  ['en', '/'],
  ['hi', '/hi'],
] as const satisfies readonly (readonly [Locale, string])[];

/** An unknown address doesn't say which language the person reads, so both are shown. */
export function NotFound() {
  return (
    <main className="opening">
      {homes.map(([locale, home]) => {
        const t = translator(locale);
        const Title = locale === 'en' ? 'h1' : 'p';
        return (
          <div key={locale} lang={locale} className="not-found">
            <Title className="ph-title">{t('notFound.title')}</Title>
            <a className="ph-button ph-button-black" href={home}>
              {t('notFound.start')}
            </a>
          </div>
        );
      })}
    </main>
  );
}
