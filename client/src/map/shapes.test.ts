import { maxLinePoints, transformDrawing, type Drawing } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import type { Point } from './camera.ts';
import {
  getConePoints,
  getDrawingBox,
  getHandle,
  getResize,
  toLinePoints,
} from './shapes.ts';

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

test('the handle ends up under the pointer', () => {
  const base = { id: 'drawing', color: '#ffffff', x: 10, y: 10 };
  const drawings: [Drawing, Point][] = [
    [
      { ...base, kind: 'circle', radius: 5 },
      { x: 30, y: 10 },
    ],
    [
      { ...base, kind: 'cone', length: 5, angle: 0 },
      { x: 10, y: 40 },
    ],
    [
      { ...base, kind: 'line', points: [0, 0, -4, 6] },
      { x: 14, y: 22 },
    ],
    [
      { ...base, kind: 'text', text: 'Trap' },
      { x: 18, y: 16 },
    ],
  ];
  const getBox = (drawing: Drawing) => getDrawingBox(drawing, 5, () => 4 / 3);
  for (const [drawing, pointer] of drawings) {
    const resize = getResize(drawing, getBox(drawing), pointer, 0.1);
    const next = transformDrawing(drawing, resize, 5);
    const handle = getHandle(next, getBox(next));
    expect(handle.x).toBeCloseTo(pointer.x);
    expect(handle.y).toBeCloseTo(pointer.y);
  }
});
