import { expect, test } from 'vitest';
import { fitCamera, zoomAt } from './camera.ts';
import { calibrate, getGridLines } from './grid.ts';

test('the whole image fits in the view and is centered', () => {
  const camera = fitCamera(
    { width: 1000, height: 500 },
    { width: 200, height: 200 },
  );
  expect(camera).toEqual({ x: 262.5, y: 12.5, zoom: 475 });
});

test('zooming keeps the point under the cursor in place', () => {
  const camera = { x: 10, y: 20, zoom: 400 };
  const point = { x: 210, y: 120 };
  const zoomed = zoomAt(camera, point, 2);
  const imagePoint = (c: typeof camera) => [
    (point.x - c.x) / c.zoom,
    (point.y - c.y) / c.zoom,
  ];
  expect(zoomed.zoom).toBe(800);
  expect(imagePoint(zoomed)).toEqual(imagePoint(camera));
});

test('grid lines cover the range and respect the offset', () => {
  expect(getGridLines(0, 5, 0, 20)).toEqual([0, 5, 10, 15, 20]);
  expect(getGridLines(2, 5, 0, 20)).toEqual([2, 7, 12, 17]);
  expect(getGridLines(12, 5, 0, 10)).toEqual([2, 7]);
  expect(getGridLines(0, 5, 11, 14)).toEqual([]);
});

test('the scale and the offset come from outlined cells', () => {
  expect(calibrate({ left: 0.13, top: 0.05, side: 0.05 }, 1, 5)).toEqual({
    widthFeet: 100,
    grid: { offsetX: 3, offsetY: 0 },
  });
  expect(calibrate({ left: 0.13, top: 0.05, side: 0.5 }, 10, 5)).toEqual({
    widthFeet: 100,
    grid: { offsetX: 3, offsetY: 0 },
  });
});
