import { describe, expect, test } from 'vite-plus/test';
import { rollAction, type PartyAction } from './actions.ts';
import { applyAction } from './apply-action.ts';
import type { Character } from './character.ts';
import { getTurnOrder } from './combat.ts';
import {
  createPartyState,
  restorePartyState,
  type PartyState,
} from './party.ts';

const character = (
  id: string,
  changes: Partial<Character> = {},
): Character => ({
  id,
  name: id,
  role: 'enemy',
  color: '#ff0000',
  iconId: null,
  portraitId: null,
  sizeFeet: 5,
  hp: 10,
  maxHp: 10,
  tempHp: 0,
  ac: 12,
  initiativeBonus: 0,
  conditions: [],
  notes: '',
  initiative: null,
  locked: false,
  place: null,
  ...changes,
});

const state: PartyState = {
  ...createPartyState('Party'),
  nodes: [
    { id: 'castle', parentId: null, kind: 'directory', name: 'Castle' },
    { id: 'hall', parentId: 'castle', kind: 'sheet', name: 'Hall' },
  ],
  characters: [
    character('elf', { place: { sheetId: 'hall', x: 1, y: 1 } }),
    character('orc'),
    character('rat'),
  ],
};

const run = (...actions: PartyAction[]) =>
  actions.reduce(
    (current, action) =>
      applyAction(current, action, { author: 'Ann', time: 1000 }),
    state,
  );

const get = (result: PartyState, id: string) =>
  result.characters.find((item) => item.id === id);

describe('places', () => {
  test('a character stands on one sheet only', () => {
    const result = run({
      type: 'character.place',
      sheetId: 'hall',
      places: [
        { id: 'elf', x: 10, y: 20 },
        { id: 'orc', x: 15, y: 20 },
      ],
    });
    expect(get(result, 'elf')?.place).toEqual({
      sheetId: 'hall',
      x: 10,
      y: 20,
    });
    expect(get(result, 'orc')?.place?.x).toBe(15);
  });

  test('deleting a directory keeps the characters from its sheets', () => {
    const result = run({ type: 'node.delete', id: 'castle' });
    expect(get(result, 'elf')?.place).toBeNull();
  });

  test('a directory is not a place', () => {
    expect(() =>
      run({
        type: 'character.place',
        sheetId: 'castle',
        places: [{ id: 'elf', x: 0, y: 0 }],
      }),
    ).toThrow('invalid');
  });
});

describe('hit points', () => {
  test('damage spends temporary hit points first and stops at zero', () => {
    const update: PartyAction = {
      type: 'character.update',
      ids: ['elf'],
      changes: { tempHp: 4 },
    };
    const hurt = run(update, {
      type: 'character.damage',
      ids: ['elf', 'orc'],
      amount: 6,
    });
    expect(get(hurt, 'elf')).toMatchObject({ hp: 8, tempHp: 0 });
    expect(get(hurt, 'orc')).toMatchObject({ hp: 4, tempHp: 0 });
    expect(hurt.log).toHaveLength(2);
    const killed = run({
      type: 'character.damage',
      ids: ['orc'],
      amount: 50,
    });
    expect(get(killed, 'orc')?.hp).toBe(0);
  });

  test('healing stops at the maximum and leaves temporary hit points', () => {
    const result = run(
      { type: 'character.update', ids: ['orc'], changes: { hp: 3, tempHp: 2 } },
      { type: 'character.damage', ids: ['orc'], amount: -50 },
    );
    expect(get(result, 'orc')).toMatchObject({ hp: 10, tempHp: 2 });
  });

  test('a lower maximum lowers current hit points', () => {
    const result = run({
      type: 'character.update',
      ids: ['orc'],
      changes: { maxHp: 7 },
    });
    expect(get(result, 'orc')?.hp).toBe(7);
  });
});

describe('combat', () => {
  const setInitiative = (id: string, initiative: number): PartyAction => ({
    type: 'character.update',
    ids: [id],
    changes: { initiative },
  });
  const next: PartyAction = { type: 'combat.turn', step: 1 };
  const back: PartyAction = { type: 'combat.turn', step: -1 };
  const begin: PartyAction[] = [
    { type: 'combat.start', ids: ['elf', 'orc', 'rat'] },
    setInitiative('elf', 5),
    setInitiative('orc', 18),
    setInitiative('rat', 11),
  ];
  const turn = (result: PartyState) => [
    result.combat?.round,
    result.combat?.currentId,
  ];

  test('turns go by initiative and rounds are counted', () => {
    expect(turn(run(...begin))).toEqual([0, null]);
    expect(turn(run(...begin, next))).toEqual([1, 'orc']);
    expect(turn(run(...begin, next, next, next))).toEqual([1, 'elf']);
    expect(turn(run(...begin, next, next, next, next))).toEqual([2, 'orc']);
  });

  test('a turn can be taken back, but not before the first one', () => {
    expect(turn(run(...begin, next, next, next, next, back))).toEqual([
      1,
      'elf',
    ]);
    expect(turn(run(...begin, next, back))).toEqual([1, 'orc']);
  });

  test('a new participant does not change whose turn it is', () => {
    const result = run(
      { type: 'combat.start', ids: ['elf', 'orc'] },
      setInitiative('elf', 5),
      setInitiative('orc', 18),
      next,
      { type: 'combat.add', ids: ['rat'] },
      setInitiative('rat', 20),
    );
    expect(turn(result)).toEqual([1, 'orc']);
    expect(order(result)).toEqual(['rat', 'orc', 'elf']);
  });

  test('deleting the current character passes the turn on', () => {
    const remove = (id: string): PartyAction => ({
      type: 'character.delete',
      ids: [id],
    });
    expect(turn(run(...begin, next, remove('orc')))).toEqual([1, 'rat']);
    expect(turn(run(...begin, next, next, next, remove('elf')))).toEqual([
      2,
      'orc',
    ]);
  });

  const order = (result: PartyState) =>
    result.combat
      ? getTurnOrder(result.combat, result.characters).map(({ id }) => id)
      : [];

  test('a moved participant keeps the place and the current turn', () => {
    const move: PartyAction = {
      type: 'combat.move',
      id: 'elf',
      beforeId: 'orc',
    };
    const moved = run(...begin, next, move);
    expect(order(moved)).toEqual(['elf', 'orc', 'rat']);
    expect(turn(moved)).toEqual([1, 'orc']);
    const last = run(...begin, { ...move, id: 'orc', beforeId: null });
    expect(order(last)).toEqual(['rat', 'elf', 'orc']);
    expect(order(run(...begin, move, setInitiative('rat', 30)))).toEqual([
      'rat',
      'elf',
      'orc',
    ]);
  });

  test('only participants can be moved', () => {
    expect(() =>
      run(
        { type: 'combat.start', ids: ['elf', 'orc'] },
        { type: 'combat.move', id: 'rat', beforeId: 'elf' },
      ),
    ).toThrow('not-found');
  });

  test('combat ends without participants', () => {
    const result = run(...begin, next, {
      type: 'combat.remove',
      ids: ['elf', 'orc', 'rat'],
    });
    expect(result.combat).toBeNull();
  });

  test('an initiative roll adds the bonus', () => {
    const roll = rollAction(
      state,
      { type: 'combat.rollInitiative', ids: ['elf'] },
      () => 13,
    );
    const result = run(
      {
        type: 'character.update',
        ids: ['elf'],
        changes: { initiativeBonus: 3 },
      },
      roll,
    );
    expect(get(result, 'elf')?.initiative).toBe(16);
  });
});

test('a party saved by an older version gets the missing parts', () => {
  expect(restorePartyState({ name: 'Old', nodes: [] })).toEqual(
    createPartyState('Old'),
  );
});
