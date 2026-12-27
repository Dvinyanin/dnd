import { expect, test } from 'vite-plus/test';
import { rollAction, type Action } from './actions.ts';
import { applyAction } from './apply-action.ts';
import {
  createCharacterSheet,
  getAbilityModifier,
  getLevelByExperience,
  getNextLevelExperience,
  getPassivePerception,
  getProficiencyBonus,
  getSaveBonus,
  getSkillBonus,
  getSpellSaveDc,
  type CharacterSheet,
} from './character-sheet.ts';
import { characterSchema, getExperienceReward } from './character.ts';
import { parseFormula } from './formula.ts';
import { createCharacter } from './new-character.ts';
import { createPartyState, type PartyState } from './party.ts';
import { getSquads } from './squads.ts';

const id = 'hero-0001';

const sheet: CharacterSheet = {
  ...createCharacterSheet(),
  level: 5,
  abilities: { str: 16, dex: 9, con: 14, int: 18, wis: 12, cha: 10 },
  saves: { int: { rank: 1, bonus: 1 } },
  skills: { perception: { rank: 2, bonus: 0 } },
  spellAbility: 'int',
  attacks: [
    {
      id: 'sword-001',
      name: 'Меч',
      ability: 'str',
      proficient: true,
      bonus: 1,
      damage: '1к8+1к6+1',
      addAbility: true,
      damageType: 'рубящий',
      notes: '',
    },
  ],
};

const state: PartyState = {
  ...createPartyState('Party'),
  characters: [{ ...createCharacter(id, 'hero'), sheet }],
};

const context = { author: 'Bob', time: 0 };

function play(before: PartyState, action: Action, ...dice: number[]) {
  const rolled = rollAction(before, action, () => dice.shift() ?? 1);
  return applyAction(before, rolled, context);
}

const attackRoll = { list: 'attacks', entryId: 'sword-001' } as const;

test('dice formulas are read in Russian and English', () => {
  expect(parseFormula('2к6 + 1d4 − 3')).toEqual({
    dice: [
      { count: 2, sides: 6 },
      { count: 1, sides: 4 },
    ],
    bonus: -3,
  });
  expect(parseFormula('к8')?.dice).toEqual([{ count: 1, sides: 8 }]);
  expect(parseFormula('20')).toEqual({ dice: [], bonus: 20 });
  expect(parseFormula('')).toEqual({ dice: [], bonus: 0 });
  for (const wrong of ['abc', '2к7', '2к6+', '-1к6', '99к6', '1к6++2', '0к6']) {
    expect(parseFormula(wrong), wrong).toBeNull();
  }
});

test('bonuses follow the rules', () => {
  expect([1, 9, 10, 11, 30].map(getAbilityModifier)).toEqual([
    -5, -1, 0, 0, 10,
  ]);
  expect([1, 4, 5, 9, 17, 20].map(getProficiencyBonus)).toEqual([
    2, 2, 3, 4, 6, 6,
  ]);
  expect(getSaveBonus(sheet, 'int')).toBe(8);
  expect(getSaveBonus(sheet, 'dex')).toBe(-1);
  expect(getSkillBonus(sheet, 'athletics')).toBe(3);
  expect(getPassivePerception(sheet)).toBe(17);
  expect(getSpellSaveDc(sheet)).toBe(15);
});

test('attack and damage are rolled from the sheet', () => {
  const attack: Action = {
    type: 'sheet.roll',
    id,
    roll: { kind: 'attack', ...attackRoll },
    mode: 'disadvantage',
  };
  expect(play(state, attack, 15, 4).log).toMatchObject([
    {
      kind: 'check',
      title: 'Меч, атака',
      dice: [{ sides: 20, results: [4] }],
      dropped: 15,
      bonus: 7,
    },
  ]);
  const damage: Action = {
    type: 'sheet.roll',
    id,
    roll: { kind: 'damage', ...attackRoll, critical: true },
    mode: 'normal',
  };
  expect(play(state, damage, 8, 7, 6, 5).log).toMatchObject([
    {
      title: 'Меч, урон, рубящий, крит',
      dice: [
        { sides: 8, results: [8, 7] },
        { sides: 6, results: [6, 5] },
      ],
      bonus: 4,
    },
  ]);
});

test('a sheet is edited in parts', () => {
  let next = play(state, {
    type: 'sheet.update',
    id,
    changes: { abilities: { str: 20 }, coins: { gp: 5 }, race: 'Эльф' },
  });
  const entry = { id: 'rope-0001', name: 'Верёвка', count: 1, notes: '' };
  const put = (count: number): Action => ({
    type: 'sheet.put',
    id,
    change: { list: 'items', entry: { ...entry, count } },
  });
  next = play(play(next, put(1)), put(2));
  const edited = next.characters[0]?.sheet;
  expect(edited?.abilities).toMatchObject({ str: 20, int: 18 });
  expect(edited?.coins).toMatchObject({ gp: 5, sp: 0 });
  expect(edited?.items).toEqual([{ ...entry, count: 2 }]);
  expect(characterSchema.safeParse(next.characters[0]).success).toBe(true);
  next = play(next, {
    type: 'sheet.remove',
    id,
    list: 'items',
    entryId: entry.id,
  });
  expect(next.characters[0]?.sheet?.items).toEqual([]);
});

test('experience is added, never goes below zero and gives a level', () => {
  const award = (amount: number): Action => ({
    type: 'character.addExperience',
    ids: [id],
    amount,
  });
  const richer = play(state, award(900));
  expect(richer.characters[0]?.experience).toBe(900);
  expect(richer.log).toMatchObject([
    { kind: 'experience', characterNames: ['Герой'], amount: 900 },
  ]);
  expect(play(richer, award(-1000)).characters[0]?.experience).toBe(0);
  expect([0, 299, 300, 900, 355_000].map(getLevelByExperience)).toEqual([
    1, 1, 2, 3, 20,
  ]);
  expect(getNextLevelExperience(1)).toBe(300);
  expect(getNextLevelExperience(20)).toBeNull();
  expect(getExperienceReward({ notes: 'Опасность 10 (5900 опыта)' })).toBe(
    5900,
  );
  expect(getExperienceReward({ notes: '', experienceReward: 50 })).toBe(50);
});

test('surprise lasts until the end of the first turn', () => {
  const goblin = createCharacter('goblin-01', 'enemy');
  let next: PartyState = {
    ...state,
    characters: [...state.characters, goblin],
  };
  const ids = ['goblin-01', id];
  next = play(next, { type: 'combat.start', ids, surprisedIds: ids });
  next = play(next, {
    type: 'combat.setSurprised',
    ids: [id],
    surprised: false,
  });
  expect(next.combat?.surprisedIds).toEqual(['goblin-01']);
  next = play(next, { type: 'combat.turn', step: 1 });
  expect(next.combat?.currentId).toBe('goblin-01');
  expect(next.combat?.surprisedIds).toEqual(['goblin-01']);
  next = play(next, { type: 'combat.turn', step: 1 });
  expect(next.combat?.surprisedIds).toEqual([]);
});

test('initiative can be rolled with advantage', () => {
  const started = play(state, { type: 'combat.start', ids: [id] });
  const next = play(
    started,
    { type: 'combat.rollInitiative', ids: [id], mode: 'advantage' },
    3,
    12,
  );
  expect(next.characters[0]?.initiative).toBe(12);
  expect(next.log).toMatchObject([{ result: 12, dropped: 3 }]);
});

test('characters are grouped by role until they get a group', () => {
  const characters = [
    createCharacter('goblin-01', 'enemy'),
    { ...createCharacter('goblin-02', 'enemy'), squad: 'Засада' },
    createCharacter('hero-0001', 'hero'),
    { ...createCharacter('horse-001', 'ally'), squad: 'Герои' },
  ];
  expect(
    getSquads(characters).map((squad) => [
      squad.name,
      squad.characters.map((item) => item.id),
    ]),
  ).toEqual([
    ['Герои', ['hero-0001', 'horse-001']],
    ['Противники', ['goblin-01']],
    ['Засада', ['goblin-02']],
  ]);
});
