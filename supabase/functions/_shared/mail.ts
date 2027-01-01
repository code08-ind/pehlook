import { setting } from './db.ts';

/**
 * Sends an email. Only to Mailpit on a developer's computer for now: the real sender is chosen with
 * the Supabase accounts (P1-02), and its call goes here.
 */
export async function sendMail(to: string, subject: string, html: string) {
  const res = await fetch(setting('MAIL_URL'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      From: { Email: 'hello@pehlook.example', Name: 'Pehlook' },
      To: [{ Email: to }],
      Subject: subject,
      HTML: html,
    }),
  });
  await res.body?.cancel();
  if (!res.ok) throw new Error('The email was not sent');
}
