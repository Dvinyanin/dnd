import { z } from 'zod';
import type { MapPlan } from './plan.ts';

export const maxImageBytes = 20 * 1024 * 1024;

export const maxPortraitBytes = 512 * 1024;

export const widthFeetLimits = { min: 1, max: 100_000 };

export const gridLimits = {
  cellFeet: { min: 0.5, max: 10_000 },
  thickness: { min: 0.5, max: 10 },
  opacity: { min: 0.05, max: 1 },
  offset: { min: -10_000, max: 10_000 },
};

const between = ({ min, max }: { min: number; max: number }) =>
  z.number().min(min).max(max);

export const widthFeetSchema = between(widthFeetLimits);

export const gridSchema = z.strictObject({
  visible: z.boolean(),
  snap: z.boolean(),
  cellFeet: between(gridLimits.cellFeet),
  thickness: between(gridLimits.thickness),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  opacity: between(gridLimits.opacity),
  offsetX: between(gridLimits.offset),
  offsetY: between(gridLimits.offset),
});

export const mapImageSchema = z.strictObject({
  id: z.string().regex(/^[\w-]{8,64}$/),
  width: z.int().min(1).max(50_000),
  height: z.int().min(1).max(50_000),
});

export type Grid = z.infer<typeof gridSchema>;

export type MapImage = z.infer<typeof mapImageSchema>;

type MapSettings = { widthFeet: number; grid: Grid };

export type SheetMap = MapSettings &
  ({ image: MapImage; plan?: never } | { plan: MapPlan; image?: never });

export const defaultWidthFeet = 100;

export const defaultGrid: Grid = {
  visible: true,
  snap: true,
  cellFeet: 5,
  thickness: 1,
  color: '#000000',
  opacity: 0.5,
  offsetX: 0,
  offsetY: 0,
};

export function heightFeet({ image, plan, widthFeet }: SheetMap): number {
  return plan ? plan.heightFeet : (widthFeet * image.height) / image.width;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

export function snapToGrid(
  { x, y }: { x: number; y: number },
  sizeFeet: number,
  { cellFeet, offsetX, offsetY }: Grid,
): { x: number; y: number } {
  const half = (Math.max(1, Math.round(sizeFeet / cellFeet)) * cellFeet) / 2;
  const snap = (value: number, offset: number) =>
    round(
      Math.round((value - half - offset) / cellFeet) * cellFeet + offset + half,
    );
  return { x: snap(x, offsetX), y: snap(y, offsetY) };
}
