import { describe, expect, test } from 'vite-plus/test';
import type { PartyAction } from './actions.ts';
import { applyAction } from './apply-action.ts';
import type { Drawing } from './drawing.ts';
import { createPartyState, type PartyState } from './party.ts';

const base = { color: '#ff0000', x: 10, y: 10 };

const drawings: Drawing[] = [
  { ...base, id: 'the-circle', kind: 'circle', radius: 20 },
  { ...base, id: 'the-cone', kind: 'cone', length: 15, angle: 0 },
  { ...base, id: 'the-line', kind: 'line', points: [0, 0, 4, 6] },
  { ...base, id: 'the-text', kind: 'text', text: 'Trap' },
];

const token = {
  id: 'elf',
  name: 'Elf',
  role: 'hero' as const,
  color: '#00ff00',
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
  place: { sheetId: 'hall', x: 0, y: 0 },
};

const state: PartyState = {
  ...createPartyState('Party'),
  nodes: [
    { id: 'hall', parentId: null, kind: 'sheet', name: 'Hall', drawings },
    { id: 'yard', parentId: null, kind: 'sheet', name: 'Yard' },
  ],
  characters: [token, { ...token, id: 'orc', place: null }],
};

const run = (...actions: PartyAction[]) =>
  actions.reduce(
    (current, action) =>
      applyAction(current, action, { author: 'Ann', time: 1000 }),
    state,
  );

const getDrawing = (result: PartyState, id: string) =>
  result.nodes[0]?.drawings?.find((item) => item.id === id);

describe('transforming drawings', () => {
  test('several drawings are moved and scaled at once', () => {
    const result = run({
      type: 'drawing.transform',
      sheetId: 'hall',
      changes: [
        { id: 'the-circle', x: 1, y: 2, scale: 2 },
        { id: 'the-cone', x: 10, y: 10, scale: 2, angle: 1 },
        { id: 'the-line', x: 10, y: 10, scale: 0.5 },
        { id: 'the-text', x: 10, y: 10, scale: 2 },
      ],
    });
    expect(getDrawing(result, 'the-circle')).toMatchObject({
      x: 1,
      y: 2,
      radius: 40,
    });
    expect(getDrawing(result, 'the-cone')).toMatchObject({
      length: 30,
      angle: 1,
    });
    expect(getDrawing(result, 'the-line')).toMatchObject({
      points: [0, 0, 2, 3],
    });
    expect(getDrawing(result, 'the-text')).toMatchObject({ sizeFeet: 6 });
  });

  test('moving a label does not fix its size', () => {
    const result = run({
      type: 'drawing.transform',
      sheetId: 'hall',
      changes: [{ id: 'the-text', x: 1, y: 1 }],
    });
    expect(getDrawing(result, 'the-text')).not.toHaveProperty('sizeFeet');
  });

  test('a drawing cannot outgrow the limits', () => {
    const grow: PartyAction = {
      type: 'drawing.transform',
      sheetId: 'hall',
      changes: [{ id: 'the-circle', x: 0, y: 0, scale: 500 }],
    };
    expect(() => run(grow, grow)).toThrow('invalid');
  });
});

describe('groups', () => {
  const group: PartyAction = {
    type: 'group.set',
    sheetId: 'hall',
    ids: ['elf', 'the-circle'],
    groupId: 'group',
  };

  test('tokens and drawings share a group until it is cleared', () => {
    const grouped = run(group);
    expect(grouped.characters[0]?.groupId).toBe('group');
    expect(getDrawing(grouped, 'the-circle')?.groupId).toBe('group');
    const cleared = run(group, { ...group, groupId: null });
    expect(cleared).toEqual(state);
  });

  test('a character from another place cannot join', () => {
    expect(() => run({ ...group, ids: ['orc', 'the-circle'] })).toThrow(
      'not-found',
    );
  });

  test('a token leaves the group with the sheet, not on a move', () => {
    const move = (sheetId: string): PartyAction => ({
      type: 'character.place',
      sheetId,
      places: [{ id: 'elf', x: 5, y: 5 }],
    });
    expect(run(group, move('hall')).characters[0]?.groupId).toBe('group');
    expect(run(group, move('yard')).characters[0]).not.toHaveProperty(
      'groupId',
    );
  });
});
