import { isInside, type TreeNode } from '@dnd/shared';

export type DropPosition = 'before' | 'inside' | 'after';

export type DropPlace = {
  parentId: string | null;
  beforeId: string | null;
};

export function getDropPosition(
  node: TreeNode,
  expanded: boolean,
  offset: number,
): DropPosition {
  if (node.kind === 'sheet') return offset < 0.5 ? 'before' : 'after';
  if (offset < 0.25) return 'before';
  if (offset > 0.75 && !expanded) return 'after';
  return 'inside';
}

export function getDropPlace(
  nodes: TreeNode[],
  draggedId: string,
  target: TreeNode,
  position: DropPosition,
): DropPlace | null {
  const parentId = position === 'inside' ? target.id : target.parentId;
  if (target.id === draggedId || isInside(nodes, parentId, draggedId)) {
    return null;
  }
  if (position === 'inside') return { parentId, beforeId: null };
  if (position === 'before') return { parentId, beforeId: target.id };

  const siblings = nodes.filter(
    (node) => node.parentId === parentId && node.id !== draggedId,
  );
  const next = siblings[siblings.indexOf(target) + 1];
  return { parentId, beforeId: next?.id ?? null };
}
