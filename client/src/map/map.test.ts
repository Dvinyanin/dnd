import { expect, test } from 'vite-plus/test';
import { defaultGrid, snapToGrid } from '@dnd/shared';
import { centerOn, fitCamera, getArea, showArea, zoomAt } from './camera.ts';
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

test('an area shown on another screen stays centered and fully visible', () => {
  const camera = { x: -100, y: -50, zoom: 2000 };
  const area = getArea(camera, { width: 1000, height: 500 }, 100);
  expect(area).toEqual({ x: 5, y: 2.5, width: 50, height: 25 });
  expect(showArea(area, { width: 1000, height: 500 }, 100)).toEqual(camera);

  const other = getArea(
    showArea(area, { width: 500, height: 500 }, 100),
    { width: 500, height: 500 },
    100,
  );
  expect(other).toEqual({ x: 5, y: -10, width: 50, height: 50 });
});

test('tokens snap to cells by their size and the grid offset', () => {
  const grid = { ...defaultGrid, offsetX: 1 };
  expect(snapToGrid({ x: 9, y: 9 }, 5, grid)).toEqual({ x: 8.5, y: 7.5 });
  expect(snapToGrid({ x: 9, y: 9 }, 10, grid)).toEqual({ x: 11, y: 10 });
  expect(snapToGrid({ x: 9, y: 9 }, 2.5, grid)).toEqual({ x: 8.5, y: 7.5 });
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

test('a character gets to the center, and the map zooms in only if needed', () => {
  const view = { width: 1000, height: 500 };
  const token = { x: 20, y: 10, sizeFeet: 5 };
  const near = centerOn({ x: 0, y: 0, zoom: 2000 }, token, view, 100);
  expect(near).toEqual({ x: 100, y: 50, zoom: 2000 });
  const far = centerOn({ x: 0, y: 0, zoom: 500 }, token, view, 100);
  expect(far.zoom).toBe(960);
  const area = getArea(far, view, 100);
  expect(area.x + area.width / 2).toBeCloseTo(token.x);
  expect(area.y + area.height / 2).toBeCloseTo(token.y);
});
