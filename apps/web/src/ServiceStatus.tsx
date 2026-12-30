'use client';

import { translator, type Locale } from '@pehlook/shared';
import { useEffect, useState } from 'react';
import { api } from './lib/api';

/** Shows that the website reaches the backend. */
export function ServiceStatus({ locale }: { locale: Locale }) {
  const [state, setState] = useState<'checking' | 'ok' | 'down'>('checking');

  useEffect(() => {
    let shown = true;
    api.health(AbortSignal.timeout(5000)).then(
      () => shown && setState('ok'),
      () => shown && setState('down'),
    );
    return () => {
      shown = false;
    };
  }, []);

  return <p role="status">{translator(locale)(`service.${state}`)}</p>;
}
