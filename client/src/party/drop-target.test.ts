import type { TreeNode } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import { getDropPlace, getDropPosition } from './drop-target.ts';

const node = (
  id: string,
  kind: TreeNode['kind'],
  parentId: string | null = null,
): TreeNode => ({ id, kind, parentId, name: id });

const castle = node('castle', 'directory');
const cellar = node('cellar', 'directory', 'castle');
const hall = node('hall', 'sheet', 'castle');
const forest = node('forest', 'sheet');
const nodes = [castle, cellar, hall, forest];

test('the middle of a directory means inside, the edges mean next to it', () => {
  expect(getDropPosition(castle, false, 0.1)).toBe('before');
  expect(getDropPosition(castle, false, 0.5)).toBe('inside');
  expect(getDropPosition(castle, false, 0.9)).toBe('after');
  expect(getDropPosition(castle, true, 0.9)).toBe('inside');
});

test('a sheet never accepts a drop inside', () => {
  expect(getDropPosition(hall, false, 0.4)).toBe('before');
  expect(getDropPosition(hall, false, 0.6)).toBe('after');
});

test('dropping after a node puts it before the next sibling', () => {
  expect(getDropPlace(nodes, 'forest', cellar, 'after')).toEqual({
    parentId: 'castle',
    beforeId: 'hall',
  });
  expect(getDropPlace(nodes, 'forest', hall, 'after')).toEqual({
    parentId: 'castle',
    beforeId: null,
  });
});

test('dropping after the previous sibling skips the dragged node', () => {
  expect(getDropPlace(nodes, 'hall', cellar, 'after')).toEqual({
    parentId: 'castle',
    beforeId: null,
  });
});

test('a directory cannot be dropped into itself', () => {
  expect(getDropPlace(nodes, 'castle', castle, 'inside')).toBeNull();
  expect(getDropPlace(nodes, 'castle', cellar, 'inside')).toBeNull();
  expect(getDropPlace(nodes, 'castle', hall, 'before')).toBeNull();
});
