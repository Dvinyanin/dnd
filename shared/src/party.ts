import type { Character, CharacterTemplate } from './character.ts';
import type { Combat } from './combat.ts';
import type { Drawing } from './drawing.ts';
import type { LogEntry } from './log.ts';
import { defaultGrid, type SheetMap } from './map.ts';

export type TreeNodeKind = 'directory' | 'sheet';

export type TreeNode = {
  id: string;
  parentId: string | null;
  kind: TreeNodeKind;
  name: string;
  map?: SheetMap;
  drawings?: Drawing[];
};

export type PartyState = {
  name: string;
  nodes: TreeNode[];
  characters: Character[];
  templates: CharacterTemplate[];
  combat: Combat | null;
  log: LogEntry[];
};

export type Party = {
  rev: number;
  state: PartyState;
};

export function createPartyState(name: string): PartyState {
  return {
    name,
    nodes: [],
    characters: [],
    templates: [],
    combat: null,
    log: [],
  };
}

export function restorePartyState(
  saved: Partial<PartyState> & { name: string },
): PartyState {
  const state = { ...createPartyState(saved.name), ...saved };
  return {
    ...state,
    nodes: state.nodes.map((node) =>
      node.map
        ? {
            ...node,
            map: { ...node.map, grid: { ...defaultGrid, ...node.map.grid } },
          }
        : node,
    ),
  };
}

export function getUsedImageIds(state: PartyState): string[] {
  return [
    ...state.nodes.map((node) => node.map?.image?.id),
    ...state.characters.map((character) => character.portraitId),
    ...state.templates.map((template) => template.portraitId),
  ].filter((id) => typeof id === 'string');
}

export function isInside(
  nodes: TreeNode[],
  nodeId: string | null,
  ancestorId: string,
): boolean {
  const parents = new Map(nodes.map((node) => [node.id, node.parentId]));
  let current: string | null | undefined = nodeId;
  while (current) {
    if (current === ancestorId) return true;
    current = parents.get(current);
  }
  return false;
}
