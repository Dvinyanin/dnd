import { z } from 'zod';
import { colorSchema, coordinateSchema, idSchema } from './ids.ts';

const lengthSchema = z.number().positive().max(1_000_000);

const base = {
  id: idSchema,
  color: colorSchema,
  x: coordinateSchema,
  y: coordinateSchema,
  groupId: idSchema.optional(),
};

export const maxLinePoints = 400;

export const maxDrawings = 300;

export const drawingSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('circle'), radius: lengthSchema }),
  z.strictObject({
    ...base,
    kind: z.literal('cone'),
    length: lengthSchema,
    angle: z.number().min(-10).max(10),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('line'),
    points: z
      .array(coordinateSchema)
      .min(4)
      .max(maxLinePoints * 2),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('text'),
    text: z.string().trim().min(1).max(200),
    sizeFeet: lengthSchema.optional(),
  }),
]);

export const drawingTransformSchema = z.strictObject({
  id: idSchema,
  x: coordinateSchema,
  y: coordinateSchema,
  scale: z.number().min(0.001).max(1000).optional(),
  angle: z.number().min(-10).max(10).optional(),
});

export type Drawing = z.infer<typeof drawingSchema>;

export type DrawingTransform = z.infer<typeof drawingTransformSchema>;

export type TextDrawing = Extract<Drawing, { kind: 'text' }>;

export const getTextFeet = ({ sizeFeet }: TextDrawing, cellFeet: number) =>
  sizeFeet ?? cellFeet * 0.6;

export function transformDrawing(
  drawing: Drawing,
  { x, y, scale = 1, angle }: DrawingTransform,
  cellFeet: number,
): Drawing {
  const moved = { ...drawing, x, y };
  switch (moved.kind) {
    case 'circle':
      return { ...moved, radius: moved.radius * scale };
    case 'cone':
      return {
        ...moved,
        length: moved.length * scale,
        angle: angle ?? moved.angle,
      };
    case 'line':
      return { ...moved, points: moved.points.map((value) => value * scale) };
    case 'text':
      return scale === 1
        ? moved
        : { ...moved, sizeFeet: getTextFeet(moved, cellFeet) * scale };
  }
}
