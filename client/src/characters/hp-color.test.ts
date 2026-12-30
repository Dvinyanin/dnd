import { expect, test } from 'vite-plus/test';
import { getHpColor } from './hp-color.ts';

test('the color of hit points changes at a half and at a quarter', () => {
  const [full, half, quarter] = [20, 10, 5].map((hp) => getHpColor(hp, 20));
  expect(new Set([full, half, quarter]).size).toBe(3);
  expect(getHpColor(11, 20)).toBe(full);
  expect(getHpColor(6, 20)).toBe(half);
  expect(getHpColor(0, 20)).toBe(quarter);
});
