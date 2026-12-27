import { z } from 'zod';
import {
  characterChangesSchema,
  characterSchema,
  nameSchema,
  templateSchema,
} from './character.ts';
import {
  drawingSchema,
  drawingTransformSchema,
  maxDrawings,
} from './drawing.ts';
import { coordinateSchema, idSchema, idsSchema } from './ids.ts';
import { diceSchema } from './log.ts';
import { gridSchema, mapImageSchema, widthFeetSchema } from './map.ts';
import { planSchema } from './plan.ts';

const action = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.strictObject({ type: z.literal(type), ...shape });

export const actionSchema = z.discriminatedUnion('type', [
  action('party.rename', { name: nameSchema }),

  action('node.create', {
    id: idSchema,
    parentId: idSchema.nullable(),
    kind: z.enum(['directory', 'sheet']),
    name: nameSchema,
  }),
  action('node.rename', { id: idSchema, name: nameSchema }),
  action('node.move', {
    id: idSchema,
    parentId: idSchema.nullable(),
    beforeId: idSchema.nullable(),
  }),
  action('node.delete', { id: idSchema }),
  action('node.setOpen', { id: idSchema, open: z.boolean() }),

  action('map.setImage', { id: idSchema, image: mapImageSchema }),
  action('map.setPlan', {
    id: idSchema,
    widthFeet: widthFeetSchema,
    plan: planSchema,
  }),
  action('map.configure', {
    id: idSchema,
    widthFeet: widthFeetSchema.optional(),
    grid: gridSchema.partial().optional(),
  }),
  action('map.remove', { id: idSchema }),

  action('drawing.add', { sheetId: idSchema, drawing: drawingSchema }),
  action('drawing.transform', {
    sheetId: idSchema,
    changes: z.array(drawingTransformSchema).min(1).max(maxDrawings),
  }),
  action('drawing.delete', {
    sheetId: idSchema,
    ids: z.array(idSchema).min(1).max(maxDrawings),
  }),
  action('drawing.clear', { sheetId: idSchema }),

  action('group.set', {
    sheetId: idSchema,
    ids: z.array(idSchema).min(1).max(500),
    groupId: idSchema.nullable(),
  }),

  action('character.create', { character: characterSchema }),
  action('character.update', {
    ids: idsSchema,
    changes: characterChangesSchema,
  }),
  action('character.place', {
    sheetId: idSchema,
    places: z
      .array(
        z.strictObject({
          id: idSchema,
          x: coordinateSchema,
          y: coordinateSchema,
        }),
      )
      .min(1)
      .max(200),
  }),
  action('character.unplace', { ids: idsSchema }),
  action('character.damage', {
    ids: idsSchema,
    amount: z.int().min(-9999).max(9999),
  }),
  action('character.delete', { ids: idsSchema }),
  action('character.assign', {
    ids: idsSchema,
    playerId: idSchema.nullable(),
  }),

  action('template.create', { template: templateSchema }),
  action('template.delete', { id: idSchema }),

  action('combat.start', { ids: idsSchema }),
  action('combat.turn', { step: z.literal([1, -1]) }),
  action('combat.add', { ids: idsSchema }),
  action('combat.remove', { ids: idsSchema }),
  action('combat.move', { id: idSchema, beforeId: idSchema.nullable() }),
  action('combat.end', {}),
  action('combat.rollInitiative', { ids: idsSchema }),

  action('dice.roll', { dice: diceSchema }),
]);

export type Action = z.infer<typeof actionSchema>;

type RandomAction = Extract<
  Action,
  { type: 'dice.roll' | 'combat.rollInitiative' }
>;

export type PartyAction =
  | Exclude<Action, RandomAction>
  | {
      type: 'dice.rolled';
      dice: z.infer<typeof diceSchema>;
      results: number[];
    }
  | {
      type: 'combat.initiativeRolled';
      rolls: { id: string; result: number }[];
    };

export function rollAction(
  input: Action,
  rollDie: (sides: number) => number,
): PartyAction {
  switch (input.type) {
    case 'dice.roll':
      return {
        type: 'dice.rolled',
        dice: input.dice,
        results: Array.from({ length: input.dice.count }, () =>
          rollDie(input.dice.sides),
        ),
      };
    case 'combat.rollInitiative':
      return {
        type: 'combat.initiativeRolled',
        rolls: input.ids.map((id) => ({ id, result: rollDie(20) })),
      };
    default:
      return input;
  }
}
