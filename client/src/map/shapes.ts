import { maxLinePoints } from '@dnd/shared';
import type { Point } from './camera.ts';

export const getDistance = (from: Point, to: Point) =>
  Math.hypot(to.x - from.x, to.y - from.y);

export const getAngle = (from: Point, to: Point) =>
  Math.atan2(to.y - from.y, to.x - from.x);

export function getConePoints(length: number, angle: number): number[] {
  const x = Math.cos(angle) * length;
  const y = Math.sin(angle) * length;
  return [0, 0, x - y / 2, y + x / 2, x + y / 2, y - x / 2];
}

export function toLinePoints(start: Point, points: Point[]): number[] {
  const step = Math.max(1, Math.ceil(points.length / (maxLinePoints - 1)));
  return points
    .filter((_, index) => index % step === 0 || index === points.length - 1)
    .flatMap(({ x, y }) => [
      Math.round((x - start.x) * 100) / 100,
      Math.round((y - start.y) * 100) / 100,
    ]);
}
