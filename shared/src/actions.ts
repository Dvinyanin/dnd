import { z } from 'zod';
import { ActionError } from './action-error.ts';
import {
  rollModeSchema,
  sheetChangesSchema,
  sheetEntrySchema,
  sheetListNames,
  sheetRollSchema,
  type RollMode,
} from './character-sheet.ts';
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
import { diceSchema, type RolledDice } from './log.ts';
import { gridSchema, mapImageSchema, widthFeetSchema } from './map.ts';
import type { PartyState } from './party.ts';
import { planSchema } from './plan.ts';
import { planSheetRoll } from './sheet-roll.ts';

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

  action('character.setHidden', { ids: idsSchema, hidden: z.boolean() }),
  action('character.setSquad', {
    ids: idsSchema,
    squad: nameSchema.nullable(),
  }),
  action('character.addExperience', {
    ids: idsSchema,
    amount: z.int().min(-10_000_000).max(10_000_000),
  }),

  action('sheet.create', { id: idSchema }),
  action('sheet.delete', { id: idSchema }),
  action('sheet.update', { id: idSchema, changes: sheetChangesSchema }),
  action('sheet.put', { id: idSchema, change: sheetEntrySchema }),
  action('sheet.remove', {
    id: idSchema,
    list: z.enum(sheetListNames),
    entryId: idSchema,
  }),
  action('sheet.roll', {
    id: idSchema,
    roll: sheetRollSchema,
    mode: rollModeSchema,
  }),

  action('template.create', { template: templateSchema }),
  action('template.delete', { id: idSchema }),

  action('combat.start', {
    ids: idsSchema,
    surprisedIds: z.array(idSchema).max(200).optional(),
  }),
  action('combat.setSurprised', { ids: idsSchema, surprised: z.boolean() }),
  action('combat.turn', { step: z.literal([1, -1]) }),
  action('combat.add', { ids: idsSchema }),
  action('combat.remove', { ids: idsSchema }),
  action('combat.move', { id: idSchema, beforeId: idSchema.nullable() }),
  action('combat.end', {}),
  action('combat.rollInitiative', {
    ids: idsSchema,
    mode: rollModeSchema.optional(),
  }),

  action('dice.roll', { dice: diceSchema }),
]);

export type Action = z.infer<typeof actionSchema>;

type RandomAction = Extract<
  Action,
  { type: 'dice.roll' | 'combat.rollInitiative' | 'sheet.roll' }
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
      rolls: ({ id: string } & D20Roll)[];
    }
  | {
      type: 'sheet.rolled';
      id: string;
      title: string;
      dice: RolledDice[];
      bonus: number;
      dropped?: number;
    };

type D20Roll = { result: number; dropped?: number };

function rollD20(mode: RollMode, rollDie: (sides: number) => number): D20Roll {
  const first = rollDie(20);
  if (mode === 'normal') return { result: first };
  const second = rollDie(20);
  const high = Math.max(first, second);
  const low = Math.min(first, second);
  return mode === 'advantage'
    ? { result: high, dropped: low }
    : { result: low, dropped: high };
}

export function rollAction(
  state: PartyState,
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
        rolls: input.ids.map((id) => ({
          id,
          ...rollD20(input.mode ?? 'normal', rollDie),
        })),
      };
    case 'sheet.roll': {
      const character = state.characters.find(({ id }) => id === input.id);
      if (!character?.sheet) throw new ActionError('not-found');
      const { title, bonus, dice } = planSheetRoll(character.sheet, input.roll);
      const base = {
        type: 'sheet.rolled' as const,
        id: input.id,
        title,
        bonus,
      };
      if (dice === 'd20') {
        const { result, ...rest } = rollD20(input.mode, rollDie);
        return { ...base, dice: [{ sides: 20, results: [result] }], ...rest };
      }
      return {
        ...base,
        dice: dice.map(({ count, sides }) => ({
          sides,
          results: Array.from({ length: count }, () => rollDie(sides)),
        })),
      };
    }
    default:
      return input;
  }
}
