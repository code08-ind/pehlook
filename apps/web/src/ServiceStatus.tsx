'use client';

import { translator, type Locale } from '@pehlook/shared';
import { useEffect, useState } from 'react';
import { api } from './lib/api';

/** Shows that the website reaches the backend. */
export function ServiceStatus({ locale }: { locale: Locale }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'checking' | 'ok' | 'down'>('checking');

  useEffect(() => {
    let shown = true;
    api.health().then(
      () => shown && setState('ok'),
      () => shown && setState('down'),
    );
    return () => {
      shown = false;
    };
  }, [attempt]);

  const t = translator(locale);
  return (
    <>
      <p role="status">{t(`service.${state}`)}</p>
      {state === 'down' && (
        <button
          type="button"
          className="ph-button ph-button-black"
          onClick={() => {
            setState('checking');
            setAttempt(attempt + 1);
          }}
        >
          {t('app.tryAgain')}
        </button>
      )}
    </>
  );
}
