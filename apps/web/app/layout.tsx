import '@fontsource/poppins/500.css';
import '@fontsource/urbanist/400.css';
import '@fontsource/urbanist/500.css';
import '@pehlook/design-system/tokens.css';
import '@pehlook/design-system/styles.css';
import './globals.css';
import { translator } from '@pehlook/i18n';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { requestLocale } from './locale';

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await requestLocale());
  return { title: t('app.name'), description: t('app.tagline'), robots: { index: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await requestLocale()}>
      <body>{children}</body>
    </html>
  );
}
