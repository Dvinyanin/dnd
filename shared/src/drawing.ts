import { z } from 'zod';
import { colorSchema, coordinateSchema, idSchema } from './ids.ts';

const lengthSchema = z.number().positive().max(1_000_000);

const base = {
  id: idSchema,
  color: colorSchema,
  x: coordinateSchema,
  y: coordinateSchema,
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
  }),
]);

export type Drawing = z.infer<typeof drawingSchema>;
