import { z } from 'zod';
import { characterSheetSchema } from './character-sheet.ts';
import { colorSchema, coordinateSchema, idSchema } from './ids.ts';

export const nameSchema = z.string().trim().min(1).max(100);

export const roles = ['hero', 'ally', 'neutral', 'enemy'] as const;

const hitPoints = z.int().min(0).max(9999);

export const experienceSchema = z.int().min(0).max(10_000_000);

const profileShape = {
  name: nameSchema,
  role: z.enum(roles),
  color: colorSchema,
  iconId: z
    .string()
    .regex(/^[a-z0-9-]{1,64}$/)
    .nullable(),
  portraitId: idSchema.nullable(),
  sizeFeet: z.number().min(1).max(100),
  hp: hitPoints,
  maxHp: z.int().min(1).max(9999),
  tempHp: hitPoints,
  ac: z.int().min(0).max(999),
  initiativeBonus: z.int().min(-100).max(100),
  conditions: z.array(z.string().trim().min(1).max(50)).max(30),
  notes: z.string().max(5000),
  experienceReward: experienceSchema.optional(),
  sheet: characterSheetSchema.optional(),
};

export const placeSchema = z.strictObject({
  sheetId: idSchema,
  x: coordinateSchema,
  y: coordinateSchema,
});

export const characterSchema = z.strictObject({
  id: idSchema,
  ...profileShape,
  initiative: z.int().min(-1000).max(1000).nullable(),
  locked: z.boolean(),
  place: placeSchema.nullable(),
  groupId: idSchema.optional(),
  playerId: idSchema.optional(),
  hidden: z.literal(true).optional(),
  squad: nameSchema.optional(),
  experience: experienceSchema.optional(),
});

export const characterChangesSchema = characterSchema
  .omit({
    id: true,
    place: true,
    groupId: true,
    playerId: true,
    hidden: true,
    squad: true,
    sheet: true,
  })
  .partial();

export const templateSchema = z.strictObject({ id: idSchema, ...profileShape });

export type Role = (typeof roles)[number];

export type Place = z.infer<typeof placeSchema>;

export type Character = z.infer<typeof characterSchema>;

export type CharacterChanges = z.infer<typeof characterChangesSchema>;

export type CharacterTemplate = z.infer<typeof templateSchema>;

export function getExperienceReward({
  experienceReward,
  notes,
}: Pick<Character, 'experienceReward' | 'notes'>): number {
  if (experienceReward !== undefined) return experienceReward;
  const written = /\(([\d\s]+) опыта\)/.exec(notes)?.[1];
  return written ? Number(written.replace(/\s/g, '')) : 0;
}

export function changeHp(character: Character, amount: number): Character {
  if (amount < 0) {
    const hp = Math.min(character.maxHp, character.hp - amount);
    return { ...character, hp };
  }
  const absorbed = Math.min(character.tempHp, amount);
  return {
    ...character,
    tempHp: character.tempHp - absorbed,
    hp: Math.max(0, character.hp - (amount - absorbed)),
  };
}
