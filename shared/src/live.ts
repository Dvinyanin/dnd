import { z } from 'zod';
import { coordinateSchema, idSchema } from './ids.ts';

const pointSchema = z.strictObject({
  x: coordinateSchema,
  y: coordinateSchema,
});

export const liveSchema = z.strictObject({
  sheetId: idSchema.nullable(),
  followingId: idSchema.nullable(),
  area: z
    .strictObject({
      x: coordinateSchema,
      y: coordinateSchema,
      width: z.number().positive().max(100_000_000),
      height: z.number().positive().max(100_000_000),
      time: z.number().nonnegative(),
    })
    .nullable(),
  drag: z
    .array(
      z.strictObject({
        id: idSchema,
        x: coordinateSchema,
        y: coordinateSchema,
      }),
    )
    .max(200),
  ruler: z.strictObject({ from: pointSchema, to: pointSchema }).nullable(),
});

export const cursorSchema = z.strictObject({
  sheetId: idSchema,
  x: coordinateSchema,
  y: coordinateSchema,
  time: z.number().nonnegative(),
});

export type Cursor = z.infer<typeof cursorSchema>;

export type Live = z.infer<typeof liveSchema>;

export type LiveArea = NonNullable<Live['area']>;

export const emptyLive: Live = {
  sheetId: null,
  followingId: null,
  area: null,
  drag: [],
  ruler: null,
};
