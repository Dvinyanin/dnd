import type { DragEvent } from 'react';

export type DragSource = {
  kind: 'character' | 'template' | 'monster';
  id: string;
};

const mimeType = 'application/x-dnd-source';

export function setDragSource(event: DragEvent, source: DragSource) {
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(mimeType, JSON.stringify(source));
}

export function hasDragSource(event: DragEvent): boolean {
  return event.dataTransfer.types.includes(mimeType);
}

export function getDragSource(event: DragEvent): DragSource | null {
  const data = event.dataTransfer.getData(mimeType);
  return data ? (JSON.parse(data) as DragSource) : null;
}
