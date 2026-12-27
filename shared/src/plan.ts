import { z } from 'zod';
import { coordinateSchema } from './ids.ts';

export const maxPlanItems = 300;

export const surfaces = [
  'rock',
  'stone',
  'wood',
  'earth',
  'grass',
  'sand',
  'snow',
  'water',
  'lava',
  'pit',
] as const;

export const doorKinds = [
  'door',
  'locked',
  'secret',
  'opening',
  'window',
] as const;

const sizeSchema = z.number().positive().max(100_000);

export const pointSchema = z.strictObject({
  x: coordinateSchema,
  y: coordinateSchema,
});

const area = {
  name: z.string().trim().min(1).max(100).optional(),
  surface: z.enum(surfaces).default('stone'),
  walls: z
    .boolean()
    .default(true)
    .describe('Draw a wall along the whole outline of the area'),
};

export const planAreaSchema = z.discriminatedUnion('shape', [
  z.strictObject({
    shape: z.literal('rect'),
    x: coordinateSchema,
    y: coordinateSchema,
    width: sizeSchema,
    height: sizeSchema,
    ...area,
  }),
  z.strictObject({
    shape: z.literal('circle'),
    x: coordinateSchema,
    y: coordinateSchema,
    radius: sizeSchema,
    ...area,
  }),
  z.strictObject({
    shape: z.literal('polygon'),
    points: z.array(pointSchema).min(3).max(200),
    ...area,
  }),
]);

export const planSchema = z.strictObject({
  heightFeet: sizeSchema.min(1),
  background: z
    .enum(surfaces)
    .default('rock')
    .describe('What is outside the areas'),
  areas: z
    .array(planAreaSchema)
    .max(maxPlanItems)
    .default([])
    .describe('Drawn in order, later ones on top'),
  walls: z
    .array(z.array(pointSchema).min(2).max(200))
    .max(maxPlanItems)
    .default([])
    .describe('Separate walls, each a polyline'),
  doors: z
    .array(
      z.strictObject({
        kind: z.enum(doorKinds),
        from: pointSchema,
        to: pointSchema,
      }),
    )
    .max(maxPlanItems)
    .default([])
    .describe('Each lies on a wall, from one jamb to the other'),
});

export type Surface = (typeof surfaces)[number];

export type MapPlan = z.infer<typeof planSchema>;

export type PlanArea = z.infer<typeof planAreaSchema>;

export type PlanDoor = MapPlan['doors'][number];

export type Box = { x: number; y: number; width: number; height: number };

export function getAreaBox(area: PlanArea): Box {
  switch (area.shape) {
    case 'rect':
      return { x: area.x, y: area.y, width: area.width, height: area.height };
    case 'circle':
      return {
        x: area.x - area.radius,
        y: area.y - area.radius,
        width: area.radius * 2,
        height: area.radius * 2,
      };
    case 'polygon': {
      const xs = area.points.map(({ x }) => x);
      const ys = area.points.map(({ y }) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    }
  }
}
