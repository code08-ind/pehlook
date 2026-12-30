import '@fontsource/poppins/500.css';
import '@fontsource/urbanist/400.css';
import '@fontsource/urbanist/500.css';
import '@pehlook/tokens/web.css';
import './ui/styles.css';
import './globals.css';
import { translator, type Locale } from '@pehlook/shared';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}

export function pageMetadata(locale: Locale): Metadata {
  const t = translator(locale);
  return { title: t('app.name'), description: t('app.tagline'), robots: { index: false } };
}
