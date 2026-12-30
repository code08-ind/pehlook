import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limitByTrust, weakestTrust } from './trust.js';

test('the weakest label wins', () => {
  assert.equal(weakestTrust(['measured', 'estimated', 'confirmed']), 'estimated');
  assert.equal(weakestTrust([]), 'unknown');
});

test('yes needs measured or confirmed facts', () => {
  assert.equal(limitByTrust('yes', ['measured', 'confirmed']), 'yes');
  assert.equal(limitByTrust('yes', ['measured', 'estimated']), 'unsure');
  assert.equal(limitByTrust('yes', []), 'unsure');
});

test('no survives an estimate but not an unknown fact', () => {
  assert.equal(limitByTrust('no', ['estimated']), 'no');
  assert.equal(limitByTrust('no', ['unknown']), 'unsure');
});
