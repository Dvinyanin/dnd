import { useState, type DragEvent } from 'react';
import type { Action, TreeNode, TreeNodeKind } from '@dnd/shared';
import {
  getDropPlace,
  getDropPosition,
  type DropPosition,
} from './drop-target.ts';
import { NameInput } from './NameInput.tsx';
import styles from './SheetTree.module.css';

type SheetTreeProps = {
  nodes: TreeNode[];
  selectedId: string;
  onSelect: (id: string) => void;
  onAction: (action: Action) => boolean;
};

type DropTarget = {
  id: string;
  position: DropPosition;
};

const newNames: Record<TreeNodeKind, string> = {
  directory: 'Новая директория',
  sheet: 'Новый лист',
};

function createId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

export function SheetTree({
  nodes,
  selectedId,
  onSelect,
  onAction,
}: SheetTreeProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  const setExpanded = (id: string, expanded: boolean) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (expanded) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = (kind: TreeNodeKind, parentId: string | null) => {
    const id = createId();
    const sent = onAction({
      type: 'node.create',
      id,
      parentId,
      kind,
      name: newNames[kind],
    });
    if (!sent) return;
    if (parentId) setExpanded(parentId, true);
    if (kind === 'sheet') onSelect(id);
    setEditingId(id);
  };

  const handleDelete = (node: TreeNode) => {
    const question =
      node.kind === 'directory'
        ? `Удалить директорию «${node.name}» со всем содержимым?`
        : `Удалить лист «${node.name}»?`;
    if (confirm(question)) onAction({ type: 'node.delete', id: node.id });
  };

  const handleCommit = (node: TreeNode, name: string) => {
    setEditingId(null);
    if (name !== node.name)
      onAction({ type: 'node.rename', id: node.id, name });
  };

  const stopDragging = () => {
    setDraggedId(null);
    setDropTarget(null);
  };

  const getPosition = (event: DragEvent, node: TreeNode) => {
    const box = event.currentTarget.getBoundingClientRect();
    return getDropPosition(
      node,
      !collapsed.has(node.id),
      (event.clientY - box.top) / box.height,
    );
  };

  const handleDragOver = (event: DragEvent, node: TreeNode) => {
    event.stopPropagation();
    if (!draggedId) return;
    const position = getPosition(event, node);
    if (!getDropPlace(nodes, draggedId, node, position)) {
      return setDropTarget(null);
    }
    event.preventDefault();
    if (dropTarget?.id !== node.id || dropTarget.position !== position) {
      setDropTarget({ id: node.id, position });
    }
  };

  const handleDrop = (event: DragEvent, node: TreeNode) => {
    event.preventDefault();
    event.stopPropagation();
    if (!draggedId) return;
    const place = getDropPlace(
      nodes,
      draggedId,
      node,
      getPosition(event, node),
    );
    if (place) onAction({ type: 'node.move', id: draggedId, ...place });
    stopDragging();
  };

  const handleRootDragOver = (event: DragEvent) => {
    if (!draggedId) return;
    event.preventDefault();
    setDropTarget(null);
  };

  const handleRootDrop = (event: DragEvent) => {
    event.preventDefault();
    if (draggedId) {
      onAction({
        type: 'node.move',
        id: draggedId,
        parentId: null,
        beforeId: null,
      });
    }
    stopDragging();
  };

  const renderRow = (node: TreeNode) => {
    const isDirectory = node.kind === 'directory';
    const expanded = !collapsed.has(node.id);

    if (node.id === editingId) {
      return (
        <div className={styles.row}>
          <NameInput
            label="Название"
            initialName={node.name}
            onCommit={(name) => handleCommit(node, name)}
            onCancel={() => setEditingId(null)}
          />
        </div>
      );
    }

    return (
      <div
        className={styles.row}
        draggable
        data-selected={node.id === selectedId || undefined}
        data-dragged={node.id === draggedId || undefined}
        data-drop={dropTarget?.id === node.id ? dropTarget.position : undefined}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', node.name);
          setDraggedId(node.id);
        }}
        onDragEnd={stopDragging}
        onDragOver={(event) => handleDragOver(event, node)}
        onDrop={(event) => handleDrop(event, node)}
      >
        <button
          className={styles.name}
          aria-expanded={isDirectory ? expanded : undefined}
          aria-current={node.id === selectedId || undefined}
          onClick={() =>
            isDirectory ? setExpanded(node.id, !expanded) : onSelect(node.id)
          }
        >
          <span className={styles.icon} aria-hidden>
            {isDirectory ? (expanded ? '▾' : '▸') : '▫'}
          </span>
          {node.name}
        </button>
        <span className={styles.tools}>
          {isDirectory && (
            <>
              <button
                title="Новый лист внутри"
                aria-label={`Новый лист в «${node.name}»`}
                onClick={() => handleCreate('sheet', node.id)}
              >
                +▫
              </button>
              <button
                title="Новая директория внутри"
                aria-label={`Новая директория в «${node.name}»`}
                onClick={() => handleCreate('directory', node.id)}
              >
                +▸
              </button>
            </>
          )}
          <button
            title="Переименовать"
            aria-label={`Переименовать «${node.name}»`}
            onClick={() => setEditingId(node.id)}
          >
            ✎
          </button>
          <button
            title="Удалить"
            aria-label={`Удалить «${node.name}»`}
            onClick={() => handleDelete(node)}
          >
            ✕
          </button>
        </span>
      </div>
    );
  };

  const renderLevel = (parentId: string | null) => (
    <ul className={styles.level}>
      {nodes
        .filter((node) => node.parentId === parentId)
        .map((node) => (
          <li key={node.id}>
            {renderRow(node)}
            {node.kind === 'directory' &&
              !collapsed.has(node.id) &&
              renderLevel(node.id)}
          </li>
        ))}
    </ul>
  );

  return (
    <nav
      className={styles.tree}
      aria-label="Листы"
      onDragOver={handleRootDragOver}
      onDrop={handleRootDrop}
    >
      <div className={styles.toolbar}>
        <button onClick={() => handleCreate('sheet', null)}>+ Лист</button>
        <button onClick={() => handleCreate('directory', null)}>
          + Директория
        </button>
      </div>
      {renderLevel(null)}
    </nav>
  );
}
