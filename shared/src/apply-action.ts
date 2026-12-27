import type { Action } from './actions.ts';
import { defaultGrid, defaultWidthFeet, type SheetMap } from './map.ts';
import { isInside, type PartyState, type TreeNode } from './party.ts';

export const maxNodes = 2000;

export type ActionErrorCode = 'invalid' | 'not-found' | 'limit';

export class ActionError extends Error {
  readonly code: ActionErrorCode;

  constructor(code: ActionErrorCode) {
    super(code);
    this.code = code;
  }
}

function findNode(nodes: TreeNode[], id: string): TreeNode {
  const node = nodes.find((item) => item.id === id);
  if (!node) throw new ActionError('not-found');
  return node;
}

function checkParent(nodes: TreeNode[], parentId: string | null) {
  if (parentId !== null && findNode(nodes, parentId).kind !== 'directory') {
    throw new ActionError('invalid');
  }
}

function updateMap(
  state: PartyState,
  id: string,
  change: (map: SheetMap | undefined) => SheetMap | undefined,
): PartyState {
  const sheet = findNode(state.nodes, id);
  if (sheet.kind !== 'sheet') throw new ActionError('invalid');
  const { map, ...rest } = sheet;
  const nextMap = change(map);
  const nextSheet = nextMap ? { ...rest, map: nextMap } : rest;
  return {
    ...state,
    nodes: state.nodes.map((node) => (node.id === id ? nextSheet : node)),
  };
}

function insertBefore(
  nodes: TreeNode[],
  node: TreeNode,
  beforeId: string | null,
): TreeNode[] {
  if (beforeId === null) return [...nodes, node];
  const index = nodes.findIndex(
    (item) => item.id === beforeId && item.parentId === node.parentId,
  );
  if (index === -1) throw new ActionError('not-found');
  return nodes.toSpliced(index, 0, node);
}

export function applyAction(state: PartyState, action: Action): PartyState {
  const { nodes } = state;

  switch (action.type) {
    case 'party.rename':
      return { ...state, name: action.name };

    case 'node.create': {
      const { id, parentId, kind, name } = action;
      if (nodes.length >= maxNodes) throw new ActionError('limit');
      if (nodes.some((node) => node.id === id)) {
        throw new ActionError('invalid');
      }
      checkParent(nodes, parentId);
      return { ...state, nodes: [...nodes, { id, parentId, kind, name }] };
    }

    case 'node.rename':
      findNode(nodes, action.id);
      return {
        ...state,
        nodes: nodes.map((node) =>
          node.id === action.id ? { ...node, name: action.name } : node,
        ),
      };

    case 'node.move': {
      const { id, parentId, beforeId } = action;
      const node = findNode(nodes, id);
      checkParent(nodes, parentId);
      if (isInside(nodes, parentId, id)) throw new ActionError('invalid');
      return {
        ...state,
        nodes: insertBefore(
          nodes.filter((item) => item.id !== id),
          { ...node, parentId },
          beforeId,
        ),
      };
    }

    case 'node.delete':
      findNode(nodes, action.id);
      return {
        ...state,
        nodes: nodes.filter((node) => !isInside(nodes, node.id, action.id)),
      };

    case 'map.setImage':
      return updateMap(state, action.id, (map) => ({
        widthFeet: defaultWidthFeet,
        grid: defaultGrid,
        ...map,
        image: action.image,
      }));

    case 'map.configure':
      return updateMap(state, action.id, (map) => {
        if (!map) throw new ActionError('not-found');
        return {
          ...map,
          widthFeet: action.widthFeet ?? map.widthFeet,
          grid: { ...map.grid, ...action.grid },
        };
      });

    case 'map.remove':
      return updateMap(state, action.id, () => undefined);
  }
}
