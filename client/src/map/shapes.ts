import {
  getTextFeet,
  maxLinePoints,
  type Drawing,
  type DrawingTransform,
} from '@dnd/shared';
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

export type Box = { x: number; y: number; width: number; height: number };

export function getDrawingBox(
  drawing: Drawing,
  cellFeet: number,
  measureText: (text: string) => number,
): Box {
  const { x, y } = drawing;
  const wrap = (points: number[]) => {
    const xs = points.filter((_, index) => index % 2 === 0);
    const ys = points.filter((_, index) => index % 2 === 1);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return {
      x: x + left,
      y: y + top,
      width: Math.max(...xs) - left,
      height: Math.max(...ys) - top,
    };
  };
  switch (drawing.kind) {
    case 'circle': {
      const { radius } = drawing;
      const side = radius * 2;
      return { x: x - radius, y: y - radius, width: side, height: side };
    }
    case 'cone':
      return wrap(getConePoints(drawing.length, drawing.angle));
    case 'line':
      return wrap(drawing.points);
    case 'text': {
      const height = getTextFeet(drawing, cellFeet);
      return { x, y, width: measureText(drawing.text) * height, height };
    }
  }
}

export function getHandle(drawing: Drawing, box: Box): Point {
  const { x, y } = drawing;
  switch (drawing.kind) {
    case 'circle':
      return { x: x + drawing.radius, y };
    case 'cone':
      return {
        x: x + Math.cos(drawing.angle) * drawing.length,
        y: y + Math.sin(drawing.angle) * drawing.length,
      };
    default:
      return { x: box.x + box.width, y: box.y + box.height };
  }
}

export function getResize(
  drawing: Drawing,
  box: Box,
  pointer: Point,
  minFeet: number,
): DrawingTransform {
  const { id, x, y } = drawing;
  const fit = (size: number, length: number) => {
    const least = Math.min(1, minFeet / length);
    return Math.min(1000, Math.max(0.001, least, size / length));
  };
  switch (drawing.kind) {
    case 'circle':
      return {
        id,
        x,
        y,
        scale: fit(getDistance(drawing, pointer), drawing.radius),
      };
    case 'cone':
      return {
        id,
        x,
        y,
        scale: fit(getDistance(drawing, pointer), drawing.length),
        angle: getAngle(drawing, pointer),
      };
    default: {
      const diagonal = Math.hypot(box.width, box.height);
      const along =
        ((pointer.x - box.x) * box.width + (pointer.y - box.y) * box.height) /
        diagonal;
      const scale = fit(along, diagonal);
      return {
        id,
        x: box.x + (x - box.x) * scale,
        y: box.y + (y - box.y) * scale,
        scale,
      };
    }
  }
}
