import { expect, test } from 'vitest';
import { limitByTrust, weakestTrust, TRUST_LABELS, type Answer, type Trust } from './trust';

/** Every mix of up to three labels, in every order. */
const mixes: Trust[][] = [[]];
for (let length = 0; length < 3; length += 1) {
  for (const mix of mixes.filter((one) => one.length === length)) {
    for (const label of TRUST_LABELS) mixes.push([...mix, label]);
  }
}

// PRD section 8: a `yes` needs every deciding fact measured or confirmed.
test.each(['yes', 'no', 'unsure'] as Answer[])('%s, for every mix of facts', (answer) => {
  expect(mixes).toHaveLength(1 + 4 + 16 + 64);
  for (const facts of mixes) {
    const sure = facts.every((fact) => fact === 'measured' || fact === 'confirmed');
    const unknown = facts.length === 0 || facts.includes('unknown');
    const expected = unknown || (answer === 'yes' && !sure) ? 'unsure' : answer;
    expect(limitByTrust(answer, facts), facts.join()).toBe(expected);
  }
});

test('the weakest label does not depend on the order of the facts', () => {
  for (const facts of mixes) {
    expect(weakestTrust([...facts].reverse()), facts.join()).toBe(weakestTrust(facts));
  }
});
