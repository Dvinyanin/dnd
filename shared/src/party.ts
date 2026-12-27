import type { SheetMap } from './map.ts';

export type TreeNodeKind = 'directory' | 'sheet';

export type TreeNode = {
  id: string;
  parentId: string | null;
  kind: TreeNodeKind;
  name: string;
  map?: SheetMap;
};

export type PartyState = {
  name: string;
  nodes: TreeNode[];
};

export type Party = {
  rev: number;
  state: PartyState;
};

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
