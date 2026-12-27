import { expect, test } from 'vite-plus/test';
import { canGroup, withGroups } from './groups.ts';

const a = { id: 'a', groupId: 'one' };
const b = { id: 'b', groupId: 'one' };
const c = { id: 'c' };
const d = { id: 'd' };

test('selecting a member selects its whole group only', () => {
  const objects = [a, b, c, d];
  expect([...withGroups(['a'], objects)]).toEqual(['a', 'b']);
  expect([...withGroups(['c'], objects)]).toEqual(['c']);
});

test('one existing group is not grouped again', () => {
  expect(canGroup([a, b])).toBe(false);
  expect(canGroup([a, b, c])).toBe(true);
  expect(canGroup([c, d])).toBe(true);
  expect(canGroup([c])).toBe(false);
});
