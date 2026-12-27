import { maxLinePoints } from '@dnd/shared';
import { expect, test } from 'vitest';
import { getConePoints, toLinePoints } from './shapes.ts';

test('a cone is as wide at the end as it is long', () => {
  const [x0, y0, x1 = 0, y1 = 0, x2 = 0, y2 = 0] = getConePoints(15, 0.7);
  expect([x0, y0]).toEqual([0, 0]);
  expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(15);
  expect(Math.hypot((x1 + x2) / 2, (y1 + y2) / 2)).toBeCloseTo(15);
});

test('a long pencil line is thinned out but keeps its ends', () => {
  const points = Array.from({ length: 3001 }, (_, x) => ({ x, y: 0 }));
  const line = toLinePoints({ x: 0, y: 0 }, points);
  expect(line.length).toBeLessThanOrEqual(maxLinePoints * 2);
  expect(line.slice(0, 2)).toEqual([0, 0]);
  expect(line.slice(-2)).toEqual([3000, 0]);
});
