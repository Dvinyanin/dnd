import { expect, test } from 'vite-plus/test';
import { createCharacterSheet } from './character-sheet.ts';
import { createCharacter } from './new-character.ts';
import {
  readPartyFile,
  replaceImageIds,
  writePartyFile,
} from './party-file.ts';
import { createPartyState, type PartyState } from './party.ts';
import { defaultGrid } from './map.ts';

const image = { id: 'image-0001', width: 100, height: 50 };

const state: PartyState = {
  ...createPartyState('Party'),
  nodes: [
    { id: 'sheet-0001', parentId: 'folder-0001', kind: 'sheet', name: 'Cave' },
    { id: 'folder-0001', parentId: null, kind: 'directory', name: 'Part 1' },
    {
      id: 'sheet-0002',
      parentId: null,
      kind: 'sheet',
      name: 'Town',
      map: { widthFeet: 100, grid: defaultGrid, image },
    },
  ],
  characters: [
    {
      ...createCharacter('hero-0001', 'hero'),
      sheet: createCharacterSheet(),
      squad: 'Scouts',
      experience: 300,
      portraitId: 'image-0002',
      place: { sheetId: 'sheet-0001', x: 5, y: 5 },
    },
  ],
  combat: {
    round: 1,
    currentId: 'hero-0001',
    participantIds: ['hero-0001'],
    surprisedIds: ['hero-0001'],
  },
};

const read = (value: Partial<PartyState>) =>
  readPartyFile(writePartyFile({ ...state, ...value }));

test('a saved party is read back unchanged', () => {
  expect(read({})).toEqual(state);
});

test('fields missing in an old file get defaults', () => {
  const file = { format: 'dnd-party', version: 1, state: { name: 'Old' } };
  expect(readPartyFile(JSON.stringify(file))).toEqual(createPartyState('Old'));
});

test('characters saved before icons get none', () => {
  const { iconId, ...hero } = createCharacter('hero-0001', 'hero');
  const { initiative, locked, place, ...template } = hero;
  void [iconId, initiative, locked, place];
  const old = { name: 'Old', characters: [hero], templates: [template] };
  const file = { format: 'dnd-party', version: 1, state: old };
  const restored = readPartyFile(JSON.stringify(file));
  expect(restored?.characters[0]?.iconId).toBeNull();
  expect(restored?.templates[0]?.iconId).toBeNull();
});

test('files of another kind or version are rejected', () => {
  expect(readPartyFile('not json')).toBeNull();
  expect(readPartyFile(JSON.stringify(state))).toBeNull();
  const file = JSON.parse(writePartyFile(state)) as object;
  expect(readPartyFile(JSON.stringify({ ...file, version: 2 }))).toBeNull();
});

test('broken links inside a party are rejected', () => {
  const [sheet, folder] = state.nodes;
  const [hero] = state.characters;
  if (!sheet || !folder || !hero) throw new Error('No test data');
  const place = { sheetId: folder.id, x: 0, y: 0 };
  const broken: Partial<PartyState>[] = [
    { nodes: [...state.nodes, sheet] },
    { nodes: [{ ...folder, parentId: folder.id }], characters: [] },
    { nodes: [{ ...folder, parentId: 'missing-0001' }], characters: [] },
    { characters: [{ ...hero, place }] },
    { characters: [{ ...hero, hp: -1 }] },
    { characters: [], combat: state.combat },
  ];
  for (const value of broken) expect(read(value)).toBeNull();
});

test('image ids are replaced in maps and portraits', () => {
  const ids = new Map([
    ['image-0001', 'new-00001'],
    ['image-0002', 'new-00002'],
  ]);
  const replaced = replaceImageIds(state, ids);
  expect(replaced.nodes[2]?.map?.image).toEqual({ ...image, id: 'new-00001' });
  expect(replaced.characters[0]?.portraitId).toBe('new-00002');
  expect(replaceImageIds(state, new Map())).toEqual(state);
});

test('a file keeps open sheets but not the players of characters', () => {
  const [sheet, ...nodes] = state.nodes;
  const [hero] = state.characters;
  if (!sheet || !hero) throw new Error('No test data');
  const opened = { nodes: [{ ...sheet, open: true as const }, ...nodes] };
  const assigned = { characters: [{ ...hero, playerId: 'user-0001' }] };
  expect(read({ ...opened, ...assigned })).toEqual({ ...state, ...opened });
});
