import { expect, test } from 'vite-plus/test';
import { bestiary } from './bestiary.ts';
import { spellSchema } from './character-sheet.ts';
import { findSpells, toCharacterSpell } from './spell.ts';
import { spells } from './spells.ts';

test('every spell of the reference fits a character sheet', () => {
  expect(new Set(spells.map(({ id }) => id)).size).toBe(spells.length);
  expect(new Set(spells.map(({ name }) => name)).size).toBe(spells.length);
  for (const spell of spells) {
    const entry = toCharacterSpell('entry-0001', spell);
    expect(spellSchema.safeParse(entry).error, spell.id).toBeUndefined();
  }
});

test('spells are found by name in both languages, level and class', () => {
  const find = (filter: Parameters<typeof findSpells>[1]) =>
    findSpells(spells, filter).map(({ id }) => id);
  expect(find({ query: 'огненный шар' })).toContain('fireball');
  expect(find({ query: 'FIREB' })).toEqual([
    'fireball',
    'delayed-blast-fireball',
  ]);
  expect(find({ query: 'черные щуп' })).toEqual(['black-tentacles']);
  const cantrips = findSpells(spells, { level: 0, className: 'Жрец' });
  expect(cantrips.length).toBeGreaterThan(3);
  expect(cantrips.every(({ level }) => level === 0)).toBe(true);
});

test('links lead to dnd.su', () => {
  for (const { id, link } of [...spells, ...bestiary]) {
    if (link === undefined) continue;
    expect(link, id).toMatch(
      /^https:\/\/dnd\.su\/(spells|bestiary)\/[\w-]+\/$/,
    );
  }
});
