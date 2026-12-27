import { z } from 'zod';
import { gridSchema, mapImageSchema, widthFeetSchema } from './map.ts';

export const nameSchema = z.string().trim().min(1).max(100);

const idSchema = z.string().regex(/^[\w-]{8,64}$/);

export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('party.rename'),
    name: nameSchema,
  }),
  z.strictObject({
    type: z.literal('node.create'),
    id: idSchema,
    parentId: idSchema.nullable(),
    kind: z.enum(['directory', 'sheet']),
    name: nameSchema,
  }),
  z.strictObject({
    type: z.literal('node.rename'),
    id: idSchema,
    name: nameSchema,
  }),
  z.strictObject({
    type: z.literal('node.move'),
    id: idSchema,
    parentId: idSchema.nullable(),
    beforeId: idSchema.nullable(),
  }),
  z.strictObject({
    type: z.literal('node.delete'),
    id: idSchema,
  }),
  z.strictObject({
    type: z.literal('map.setImage'),
    id: idSchema,
    image: mapImageSchema,
  }),
  z.strictObject({
    type: z.literal('map.configure'),
    id: idSchema,
    widthFeet: widthFeetSchema.optional(),
    grid: gridSchema.partial().optional(),
  }),
  z.strictObject({
    type: z.literal('map.remove'),
    id: idSchema,
  }),
]);

export type Action = z.infer<typeof actionSchema>;
