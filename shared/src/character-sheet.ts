import { z } from 'zod';
import { idSchema } from './ids.ts';
import { formulaSchema } from './formula.ts';

export const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

export type Ability = (typeof abilities)[number];

export const abilityNames: Record<Ability, string> = {
  str: 'Сила',
  dex: 'Ловкость',
  con: 'Телосложение',
  int: 'Интеллект',
  wis: 'Мудрость',
  cha: 'Харизма',
};

export const skills = {
  acrobatics: { name: 'Акробатика', ability: 'dex' },
  investigation: { name: 'Анализ', ability: 'int' },
  athletics: { name: 'Атлетика', ability: 'str' },
  perception: { name: 'Внимательность', ability: 'wis' },
  survival: { name: 'Выживание', ability: 'wis' },
  performance: { name: 'Выступление', ability: 'cha' },
  intimidation: { name: 'Запугивание', ability: 'cha' },
  history: { name: 'История', ability: 'int' },
  sleightOfHand: { name: 'Ловкость рук', ability: 'dex' },
  arcana: { name: 'Магия', ability: 'int' },
  medicine: { name: 'Медицина', ability: 'wis' },
  deception: { name: 'Обман', ability: 'cha' },
  nature: { name: 'Природа', ability: 'int' },
  insight: { name: 'Проницательность', ability: 'wis' },
  religion: { name: 'Религия', ability: 'int' },
  stealth: { name: 'Скрытность', ability: 'dex' },
  persuasion: { name: 'Убеждение', ability: 'cha' },
  animalHandling: { name: 'Уход за животными', ability: 'wis' },
} as const satisfies Record<string, { name: string; ability: Ability }>;

export type Skill = keyof typeof skills;

export const skillIds = Object.keys(skills) as [Skill, ...Skill[]];

export const coinNames = {
  cp: 'мм',
  sp: 'см',
  ep: 'эм',
  gp: 'зм',
  pp: 'пм',
} as const;

export type Coin = keyof typeof coinNames;

export const coins = Object.keys(coinNames) as [Coin, ...Coin[]];

export const slotLevels = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const;

export type SlotLevel = (typeof slotLevels)[number];

const abilitySchema = z.enum(abilities);

const bonusSchema = z.int().min(-100).max(100);

const shortText = z.string().max(200);

const longText = z.string().max(10_000);

const nameSchema = z.string().trim().min(1).max(100);

const proficiencySchema = z.strictObject({
  rank: z.literal([0, 1, 2]),
  bonus: bonusSchema,
});

export type Proficiency = z.infer<typeof proficiencySchema>;

const slotSchema = z.strictObject({
  max: z.int().min(0).max(99),
  used: z.int().min(0).max(99),
});

const damageShape = {
  damage: formulaSchema,
  addAbility: z.boolean(),
  damageType: z.string().max(60),
};

export const attackSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  ability: abilitySchema.nullable(),
  proficient: z.boolean(),
  bonus: bonusSchema,
  ...damageShape,
  notes: z.string().max(1000),
});

export const itemSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  count: z.int().min(0).max(1_000_000),
  notes: z.string().max(1000),
});

export const spellSchema = z.strictObject({
  id: idSchema,
  name: nameSchema,
  level: z.int().min(0).max(9),
  prepared: z.boolean(),
  check: z.enum(['attack', ...abilities]).nullable(),
  ...damageShape,
  notes: z.string().max(4000),
  link: z.string().regex(/^(https:\/\/\S{1,300})?$/),
});

const scalarShape = {
  className: shortText,
  level: z.int().min(1).max(20),
  race: shortText,
  background: shortText,
  alignment: shortText,
  inspiration: z.boolean(),
  speed: shortText,
  hitDice: shortText,
  hitDiceUsed: z.int().min(0).max(99),
  deathSuccesses: z.int().min(0).max(3),
  deathFailures: z.int().min(0).max(3),
  spellAbility: abilitySchema.nullable(),
  spellBonus: bonusSchema,
  features: longText,
  proficiencies: longText,
  personality: longText,
};

const scoreSchema = z.int().min(1).max(30);

const coinSchema = z.int().min(0).max(10_000_000);

const savesSchema = z.partialRecord(abilitySchema, proficiencySchema);

const skillsSchema = z.partialRecord(z.enum(skillIds), proficiencySchema);

const slotsSchema = z.partialRecord(z.enum(slotLevels), slotSchema);

export const characterSheetSchema = z.strictObject({
  ...scalarShape,
  abilities: z.record(abilitySchema, scoreSchema),
  saves: savesSchema,
  skills: skillsSchema,
  coins: z.record(z.enum(coins), coinSchema),
  slots: slotsSchema,
  attacks: z.array(attackSchema).max(100),
  items: z.array(itemSchema).max(300),
  spells: z.array(spellSchema).max(300),
});

export const sheetChangesSchema = z
  .strictObject({
    ...scalarShape,
    abilities: z.partialRecord(abilitySchema, scoreSchema),
    saves: savesSchema,
    skills: skillsSchema,
    coins: z.partialRecord(z.enum(coins), coinSchema),
    slots: slotsSchema,
  })
  .partial();

export const sheetListNames = ['attacks', 'items', 'spells'] as const;

export const sheetEntrySchema = z.discriminatedUnion('list', [
  z.strictObject({ list: z.literal('attacks'), entry: attackSchema }),
  z.strictObject({ list: z.literal('items'), entry: itemSchema }),
  z.strictObject({ list: z.literal('spells'), entry: spellSchema }),
]);

export const rollModes = ['normal', 'advantage', 'disadvantage'] as const;

export type RollMode = (typeof rollModes)[number];

export const rollModeSchema = z.enum(rollModes);

export const sheetRollSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ability'), ability: abilitySchema }),
  z.strictObject({ kind: z.literal('save'), ability: abilitySchema }),
  z.strictObject({ kind: z.literal('skill'), skill: z.enum(skillIds) }),
  z.strictObject({ kind: z.literal('death') }),
  z.strictObject({
    kind: z.literal('attack'),
    list: z.enum(['attacks', 'spells']),
    entryId: idSchema,
  }),
  z.strictObject({
    kind: z.literal('damage'),
    list: z.enum(['attacks', 'spells']),
    entryId: idSchema,
    critical: z.boolean(),
  }),
]);

export type CharacterSheet = z.infer<typeof characterSheetSchema>;

export type SheetChanges = z.infer<typeof sheetChangesSchema>;

export type SheetEntry = z.infer<typeof sheetEntrySchema>;

export type SheetListName = (typeof sheetListNames)[number];

export type SheetRoll = z.infer<typeof sheetRollSchema>;

export type Attack = z.infer<typeof attackSchema>;

export type Item = z.infer<typeof itemSchema>;

export type CharacterSpell = z.infer<typeof spellSchema>;

export function createCharacterSheet(): CharacterSheet {
  return {
    className: '',
    level: 1,
    race: '',
    background: '',
    alignment: '',
    inspiration: false,
    speed: '30 фт',
    hitDice: '',
    hitDiceUsed: 0,
    deathSuccesses: 0,
    deathFailures: 0,
    spellAbility: null,
    spellBonus: 0,
    features: '',
    proficiencies: '',
    personality: '',
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: {},
    skills: {},
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    slots: {},
    attacks: [],
    items: [],
    spells: [],
  };
}

export const updateSheet = (
  sheet: CharacterSheet,
  changes: SheetChanges,
): CharacterSheet => ({
  ...sheet,
  ...changes,
  abilities: { ...sheet.abilities, ...changes.abilities },
  saves: { ...sheet.saves, ...changes.saves },
  skills: { ...sheet.skills, ...changes.skills },
  coins: { ...sheet.coins, ...changes.coins },
  slots: { ...sheet.slots, ...changes.slots },
});

function putEntry<T extends { id: string }>(entries: T[], entry: T): T[] {
  return entries.some(({ id }) => id === entry.id)
    ? entries.map((item) => (item.id === entry.id ? entry : item))
    : [...entries, entry];
}

export function putSheetEntry(
  sheet: CharacterSheet,
  change: SheetEntry,
): CharacterSheet {
  switch (change.list) {
    case 'attacks':
      return { ...sheet, attacks: putEntry(sheet.attacks, change.entry) };
    case 'items':
      return { ...sheet, items: putEntry(sheet.items, change.entry) };
    case 'spells':
      return { ...sheet, spells: putEntry(sheet.spells, change.entry) };
  }
}

export const getAbilityModifier = (score: number) =>
  Math.floor((score - 10) / 2);

export const getProficiencyBonus = (level: number) => Math.ceil(level / 4) + 1;

const noProficiency: Proficiency = { rank: 0, bonus: 0 };

function getCheckBonus(
  sheet: CharacterSheet,
  ability: Ability,
  { rank, bonus }: Proficiency = noProficiency,
): number {
  return (
    getAbilityModifier(sheet.abilities[ability]) +
    getProficiencyBonus(sheet.level) * rank +
    bonus
  );
}

export const getSaveBonus = (sheet: CharacterSheet, ability: Ability) =>
  getCheckBonus(sheet, ability, sheet.saves[ability]);

export const getSkillBonus = (sheet: CharacterSheet, skill: Skill) =>
  getCheckBonus(sheet, skills[skill].ability, sheet.skills[skill]);

export const getPassivePerception = (sheet: CharacterSheet) =>
  10 + getSkillBonus(sheet, 'perception');

const getModifier = (sheet: CharacterSheet, ability: Ability | null) =>
  ability ? getAbilityModifier(sheet.abilities[ability]) : 0;

export const getAttackBonus = (sheet: CharacterSheet, attack: Attack) =>
  getModifier(sheet, attack.ability) +
  (attack.proficient ? getProficiencyBonus(sheet.level) : 0) +
  attack.bonus;

export const getSpellAttackBonus = (sheet: CharacterSheet) =>
  getModifier(sheet, sheet.spellAbility) +
  getProficiencyBonus(sheet.level) +
  sheet.spellBonus;

export const getSpellSaveDc = (sheet: CharacterSheet) =>
  8 + getSpellAttackBonus(sheet);

export const getDamageBonus = (
  sheet: CharacterSheet,
  entry: Attack | CharacterSpell,
) =>
  entry.addAbility
    ? getModifier(
        sheet,
        'ability' in entry ? entry.ability : sheet.spellAbility,
      )
    : 0;

const levelExperience = [
  0, 300, 900, 2700, 6500, 14_000, 23_000, 34_000, 48_000, 64_000, 85_000,
  100_000, 120_000, 140_000, 165_000, 195_000, 225_000, 265_000, 305_000,
  355_000,
];

export const getLevelByExperience = (experience: number) =>
  levelExperience.filter((needed) => needed <= experience).length;

export const getNextLevelExperience = (level: number): number | null =>
  levelExperience[level] ?? null;
