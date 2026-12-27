import { describe, expect, test } from 'vitest';
import type { Action } from './actions.ts';
import { applyAction, maxNodes } from './apply-action.ts';
import type { PartyState, TreeNode } from './party.ts';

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
  name: 'Party',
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

const run = (action: Action) => applyAction(state, action);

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
        { name: 'Full', nodes },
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

test('rename of a deleted node is rejected', () => {
  expect(() =>
    run({ type: 'node.rename', id: 'missing', name: 'New' }),
  ).toThrow('not-found');
});
