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
  open?: true;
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
    combat: state.combat && {
      ...state.combat,
      surprisedIds: state.combat.surprisedIds ?? [],
    },
    nodes: state.nodes.map((node) =>
      node.map
        ? {
            ...node,
            map: { ...node.map, grid: { ...defaultGrid, ...node.map.grid } },
          }
        : node,
    ),
    characters: state.characters.map((item) => ({
      ...item,
      iconId: item.iconId ?? null,
    })),
    templates: state.templates.map((item) => ({
      ...item,
      iconId: item.iconId ?? null,
    })),
  };
}

export const getOpenSheetIds = (nodes: TreeNode[]): ReadonlySet<string> =>
  new Set(nodes.filter(({ open }) => open).map(({ id }) => id));

export function isSeenByPlayers(
  { nodes }: PartyState,
  { place, playerId, hidden }: Character,
): boolean {
  if (playerId) return true;
  if (hidden) return false;
  return nodes.some(({ id, open }) => id === place?.sheetId && open);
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
