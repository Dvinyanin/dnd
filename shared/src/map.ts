import { z } from 'zod';

export const maxImageBytes = 20 * 1024 * 1024;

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

export type SheetMap = {
  image: MapImage;
  widthFeet: number;
  grid: Grid;
};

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

export function heightFeet({ image, widthFeet }: SheetMap): number {
  return (widthFeet * image.height) / image.width;
}
