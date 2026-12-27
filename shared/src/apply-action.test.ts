import { describe, expect, test } from 'vite-plus/test';
import type { PartyAction } from './actions.ts';
import { applyAction as apply, maxNodes } from './apply-action.ts';
import { defaultGrid, heightFeet } from './map.ts';
import {
  createPartyState,
  getUsedImageIds,
  type PartyState,
  type TreeNode,
} from './party.ts';
import { planSchema } from './plan.ts';

const directory = (id: string, parentId: string | null = null): TreeNode => ({
  id,
  parentId,
  kind: 'directory',
  name: id,
});

const sheet = (id: string, parentId: string | null = null): TreeNode => ({
  id,
  parentId,
  kind: 'sheet',
  name: id,
});

const state: PartyState = {
  ...createPartyState('Party'),
  nodes: [
    directory('castle'),
    directory('cellar', 'castle'),
    sheet('hall', 'castle'),
    sheet('crypt', 'cellar'),
    sheet('forest'),
  ],
};

const childrenOf = (result: PartyState, parentId: string | null) =>
  result.nodes
    .filter((node) => node.parentId === parentId)
    .map((node) => node.id);

const applyAction = (target: PartyState, action: PartyAction) =>
  apply(target, action, { author: 'Ann', time: 1000 });

const run = (action: PartyAction) => applyAction(state, action);

describe('create', () => {
  test('adds a node to the end of its directory', () => {
    const result = run({ type: 'node.create', ...sheet('tower', 'castle') });
    expect(childrenOf(result, 'castle')).toEqual(['cellar', 'hall', 'tower']);
  });

  test.each([
    ['a sheet as the parent', sheet('new', 'hall'), 'invalid'],
    ['a missing parent', sheet('new', 'missing'), 'not-found'],
    ['a used id', sheet('hall'), 'invalid'],
  ])('rejects %s', (_, node, code) => {
    expect(() => run({ type: 'node.create', ...node })).toThrow(code);
  });

  test('rejects nodes over the limit', () => {
    const nodes = Array.from({ length: maxNodes }, (_, i) => sheet(`s${i}`));
    expect(() =>
      applyAction(
        { ...state, nodes },
        { type: 'node.create', ...sheet('new') },
      ),
    ).toThrow('limit');
  });
});

describe('move', () => {
  test('puts a node before a sibling in another directory', () => {
    const result = run({
      type: 'node.move',
      id: 'forest',
      parentId: 'castle',
      beforeId: 'hall',
    });
    expect(childrenOf(result, 'castle')).toEqual(['cellar', 'forest', 'hall']);
    expect(childrenOf(result, null)).toEqual(['castle']);
  });

  test('keeps the contents of a moved directory', () => {
    const result = run({
      type: 'node.move',
      id: 'cellar',
      parentId: null,
      beforeId: null,
    });
    expect(childrenOf(result, null)).toEqual(['castle', 'forest', 'cellar']);
    expect(childrenOf(result, 'cellar')).toEqual(['crypt']);
  });

  test.each([
    ['into itself', 'castle', 'castle'],
    ['into its own subdirectory', 'castle', 'cellar'],
    ['into a sheet', 'forest', 'hall'],
  ])('rejects moving %s', (_, id, parentId) => {
    expect(() =>
      run({ type: 'node.move', id, parentId, beforeId: null }),
    ).toThrow('invalid');
  });
});

test('delete removes everything inside a directory', () => {
  const result = run({ type: 'node.delete', id: 'castle' });
  expect(result.nodes.map((node) => node.id)).toEqual(['forest']);
});

describe('map', () => {
  const image = { id: 'image-0001', width: 2000, height: 1000 };
  const withMap = run({ type: 'map.setImage', id: 'hall', image });
  const mapOf = (result: PartyState) =>
    result.nodes.find((node) => node.id === 'hall')?.map;

  test('a new image gets a default size and a 5-foot grid', () => {
    expect(mapOf(withMap)).toMatchObject({
      image,
      widthFeet: 100,
      grid: { visible: true, cellFeet: 5 },
    });
  });

  test('settings change one by one and survive a new image', () => {
    const configured = applyAction(withMap, {
      type: 'map.configure',
      id: 'hall',
      widthFeet: 60,
      grid: { thickness: 3 },
    });
    const sharper = { id: 'image-0002', width: 4000, height: 2000 };
    const result = applyAction(configured, {
      type: 'map.setImage',
      id: 'hall',
      image: sharper,
    });
    expect(mapOf(result)).toMatchObject({
      image: sharper,
      widthFeet: 60,
      grid: { thickness: 3, cellFeet: 5 },
    });
  });

  test('moving a sheet keeps its map', () => {
    const result = applyAction(withMap, {
      type: 'node.move',
      id: 'hall',
      parentId: null,
      beforeId: null,
    });
    expect(mapOf(result)).toEqual(mapOf(withMap));
  });

  test('a map can be removed', () => {
    const result = applyAction(withMap, { type: 'map.remove', id: 'hall' });
    expect(result).toEqual(state);
  });

  test('a plan replaces an image, and an image replaces a plan', () => {
    const plan = planSchema.parse({
      heightFeet: 40,
      areas: [{ shape: 'rect', x: 5, y: 5, width: 20, height: 15 }],
    });
    const planned = applyAction(withMap, {
      type: 'map.setPlan',
      id: 'hall',
      widthFeet: 60,
      plan,
    });
    const map = mapOf(planned);
    expect(map).toEqual({ widthFeet: 60, grid: defaultGrid, plan });
    expect(map && heightFeet(map)).toBe(40);
    expect(getUsedImageIds(planned)).toEqual([]);

    const result = applyAction(planned, {
      type: 'map.setImage',
      id: 'hall',
      image,
    });
    expect(mapOf(result)).toEqual({ widthFeet: 60, grid: defaultGrid, image });
  });

  test('a directory has no map', () => {
    expect(() => run({ type: 'map.setImage', id: 'castle', image })).toThrow(
      'invalid',
    );
  });

  test('settings need an image first', () => {
    expect(() =>
      run({ type: 'map.configure', id: 'hall', widthFeet: 50 }),
    ).toThrow('not-found');
  });
});

test('rename of a deleted node is rejected', () => {
  expect(() =>
    run({ type: 'node.rename', id: 'missing', name: 'New' }),
  ).toThrow('not-found');
});
