import { expect, test } from 'vitest';
import { limitByTrust, weakestTrust, type Trust } from './trust';

test('the weakest label wins', () => {
  expect(weakestTrust(['measured', 'estimated', 'confirmed'])).toBe('estimated');
  expect(weakestTrust([])).toBe('unknown');
});

test('yes needs measured or confirmed facts', () => {
  expect(limitByTrust('yes', ['measured', 'confirmed'])).toBe('yes');
  expect(limitByTrust('yes', ['measured', 'estimated'])).toBe('unsure');
  expect(limitByTrust('yes', [])).toBe('unsure');
});

test('no survives an estimate but not an unknown fact', () => {
  expect(limitByTrust('no', ['estimated'])).toBe('no');
  expect(limitByTrust('no', ['unknown'])).toBe('unsure');
});

test('a label nobody knows never counts as proof', () => {
  for (const strange of ['guess', '', null, undefined] as unknown as Trust[]) {
    expect(weakestTrust([strange])).toBe('unknown');
    expect(limitByTrust('yes', ['measured', strange])).toBe('unsure');
    expect(limitByTrust('no', [strange])).toBe('unsure');
  }
});
