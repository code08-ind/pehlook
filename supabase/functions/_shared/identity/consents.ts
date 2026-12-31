import { z } from 'zod';
import { db } from '../db.ts';
import { ProblemError } from '../http.ts';

/** The text people agree to now. Change it with every change of that text. */
export const POLICY_VERSION = '2027-01-draft';

const PURPOSES = [
  'preview_processing',
  'improve_accuracy',
  'style_recommendations',
  'marketing',
] as const;
type Purpose = (typeof PURPOSES)[number];

/** `PUT /me/consents/{purpose}`. The app names the text it showed. */
export const agreement = z.strictObject({ policyVersion: z.string().max(40) });

export interface Consents {
  policyVersion: string;
  items: {
    purpose: Purpose;
    granted: boolean;
    policyVersion: string | null;
    grantedAt: string | null;
  }[];
}

export function purposeOf(name: string | undefined): Purpose {
  const purpose = PURPOSES.find((known) => known === name);
  if (!purpose) throw new ProblemError('NOT_FOUND');
  return purpose;
}

export async function readConsents(userId: string): Promise<Consents> {
  const { data } = await db()
    .from('consents')
    .select('purpose, policy_version, granted_at')
    .eq('user_id', userId)
    .is('withdrawn_at', null)
    .throwOnError();
  return {
    policyVersion: POLICY_VERSION,
    items: PURPOSES.map((purpose) => {
      const given = data.find((row) => row.purpose === purpose);
      return {
        purpose,
        granted: !!given,
        policyVersion: given?.policy_version ?? null,
        grantedAt: given ? new Date(given.granted_at).toISOString() : null,
      };
    }),
  };
}

/** Agreeing to a text that has changed since would not be agreeing to ours. */
export async function giveConsent(userId: string, purpose: Purpose, policyVersion: string) {
  if (policyVersion !== POLICY_VERSION) throw new ProblemError('WRONG_STATE');
  await db()
    .rpc('give_consent', { p_user: userId, p_purpose: purpose, p_version: policyVersion })
    .throwOnError();
}

export async function withdrawConsent(userId: string, purpose: Purpose) {
  await db().rpc('withdraw_consent', { p_user: userId, p_purpose: purpose }).throwOnError();
}
