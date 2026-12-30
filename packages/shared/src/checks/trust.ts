/** Trust labels, strongest first. See docs/01-PRD.md section 8. */
export const TRUST_LABELS = ['measured', 'confirmed', 'estimated', 'unknown'] as const;
export type Trust = (typeof TRUST_LABELS)[number];
export type Answer = 'yes' | 'no' | 'unsure';

/** No facts at all counts as unknown. */
export function weakestTrust(labels: readonly Trust[]): Trust {
  if (labels.length === 0) return 'unknown';
  return labels.reduce((weakest, label) =>
    TRUST_LABELS.indexOf(label) > TRUST_LABELS.indexOf(weakest) ? label : weakest,
  );
}

/** A `yes` needs every deciding fact to be measured or confirmed. Unknown facts decide nothing. */
export function limitByTrust(answer: Answer, facts: readonly Trust[]): Answer {
  const weakest = weakestTrust(facts);
  if (weakest === 'unknown') return 'unsure';
  if (answer === 'yes' && weakest === 'estimated') return 'unsure';
  return answer;
}
