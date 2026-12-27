import { expect, test } from 'vite-plus/test';
import { bestiary } from './bestiary.ts';
import { characterSchema } from './character.ts';
import { findMonsters, formatChallenge } from './monster.ts';
import { iconGroups, isIconId } from './icons.ts';
import { createFromMonster, sizes } from './new-character.ts';

const find = (filter: Parameters<typeof findMonsters>[1]) =>
  findMonsters(bestiary, filter).map(({ id }) => id);

test('every monster makes a valid character', () => {
  const feet = sizes.map((size) => size.feet);
  for (const monster of bestiary) {
    const character = createFromMonster('character-0001', monster, []);
    expect(characterSchema.safeParse(character).error).toBeUndefined();
    expect(feet).toContain(monster.sizeFeet);
    expect(isIconId(monster.iconId), monster.id).toBe(true);
  }
  expect(new Set(bestiary.map(({ id }) => id)).size).toBe(bestiary.length);
  expect(new Set(bestiary.map(({ name }) => name)).size).toBe(bestiary.length);
});

test('icons differ in ids and names', () => {
  const icons = iconGroups.flatMap((group) => group.icons);
  expect(new Set(icons.map(({ id }) => id)).size).toBe(icons.length);
  expect(new Set(icons.map(({ name }) => name)).size).toBe(icons.length);
});

test('a character from the bestiary is a numbered enemy with full hit points', () => {
  const [goblin] = findMonsters(bestiary, { query: 'гоблин' });
  expect(
    goblin && createFromMonster('character-0001', goblin, ['Гоблин 1']),
  ).toMatchObject({
    name: 'Гоблин 2',
    role: 'enemy',
    hp: 7,
    maxHp: 7,
    ac: 15,
    iconId: 'goblin-head',
    initiativeBonus: 2,
    place: null,
  });
});

test('monsters are found by either name, type and challenge', () => {
  expect(find({ query: 'ГОБЛИН' })).toEqual(['goblin', 'hobgoblin']);
  expect(find({ query: 'owlbear' })).toEqual(['owlbear']);
  expect(find({ query: 'дракон красный взрослый' })).toEqual([
    'adult-red-dragon',
  ]);
  expect(find({ query: 'черный медведь' })).toEqual(['black-bear']);
  expect(find({ type: 'Нежить', minChallenge: 10 })).toEqual(
    [
      'mummy-lord',
      'lich',
      'vampire-vampire',
      'vampire-bat',
      'vampire-mist',
    ].sort((a, b) => find({}).indexOf(a) - find({}).indexOf(b)),
  );
  expect(find({ query: 'нет такого' })).toEqual([]);
});

test('low challenge is written as a fraction', () => {
  expect([0, 0.125, 0.25, 0.5, 1, 30].map(formatChallenge)).toEqual([
    '0',
    '1/8',
    '1/4',
    '1/2',
    '1',
    '30',
  ]);
});
