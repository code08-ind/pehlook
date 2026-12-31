/** Trust labels, strongest first. See docs/01-PRD.md section 8. */
export const TRUST_LABELS = ['measured', 'confirmed', 'estimated', 'unknown'] as const;
export type Trust = (typeof TRUST_LABELS)[number];
export type Answer = 'yes' | 'no' | 'unsure';

/** A label this version doesn't know, from the database or old saved data, counts as unknown. */
const strength = (label: Trust) => {
  const at = TRUST_LABELS.indexOf(label);
  return at === -1 ? TRUST_LABELS.length - 1 : at;
};

/** No facts at all counts as unknown. */
export function weakestTrust(labels: readonly Trust[]): Trust {
  if (labels.length === 0) return 'unknown';
  return TRUST_LABELS[Math.max(...labels.map(strength))] ?? 'unknown';
}

/** A `yes` needs every deciding fact to be measured or confirmed. Unknown facts decide nothing. */
export function limitByTrust(answer: Answer, facts: readonly Trust[]): Answer {
  const weakest = weakestTrust(facts);
  if (weakest === 'unknown') return 'unsure';
  if (answer === 'yes' && weakest === 'estimated') return 'unsure';
  return answer;
}
