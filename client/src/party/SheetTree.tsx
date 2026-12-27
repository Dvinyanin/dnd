import { useState, type DragEvent } from 'react';
import type { TreeNode, TreeNodeKind } from '@dnd/shared';
import { createId } from '../create-id.ts';
import {
  getDropPlace,
  getDropPosition,
  type DropPosition,
} from './drop-target.ts';
import { NameInput } from './NameInput.tsx';
import type { SendAction } from './party-connection.ts';
import styles from './SheetTree.module.css';
import { TreeIcon } from './TreeIcon.tsx';

type SheetTreeProps = {
  nodes: TreeNode[];
  isMaster: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAction: SendAction;
};

type DropTarget = {
  id: string;
  position: DropPosition;
};

type PendingName = {
  id: string;
  name: string;
};

const rootId = 'root';

const newNames: Record<TreeNodeKind, string> = {
  directory: 'Новая директория',
  sheet: 'Новый лист',
};

export function SheetTree({
  nodes: savedNodes,
  isMaster,
  selectedId,
  onSelect,
  onAction,
}: SheetTreeProps) {
  const [pendingName, setPendingName] = useState<PendingName | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  const nodes = savedNodes.map((node) =>
    node.id === pendingName?.id ? { ...node, name: pendingName.name } : node,
  );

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
    setExpanded(parentId ?? rootId, true);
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
    if (name === node.name) return;
    const pending = { id: node.id, name };
    setPendingName(pending);
    onAction({ type: 'node.rename', ...pending }, () => {
      setPendingName((current) => (current === pending ? null : current));
    });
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
    if (dropTarget?.id !== rootId) {
      setDropTarget({ id: rootId, position: 'inside' });
    }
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

  const renderCreateButtons = (parentId: string | null, name: string) => (
    <>
      <button
        title="Новый лист"
        aria-label={`Новый лист в «${name}»`}
        onClick={() => handleCreate('sheet', parentId)}
      >
        <TreeIcon name="addSheet" />
      </button>
      <button
        title="Новая директория"
        aria-label={`Новая директория в «${name}»`}
        onClick={() => handleCreate('directory', parentId)}
      >
        <TreeIcon name="addDirectory" />
      </button>
    </>
  );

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
        draggable={isMaster}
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
            {isDirectory ? expanded ? '▾' : '▸' : <TreeIcon name="sheet" />}
          </span>
          {node.name}
        </button>
        {isMaster && renderTools(node)}
      </div>
    );
  };

  const renderTools = (node: TreeNode) => (
    <>
      <span className={styles.tools}>
        {node.kind === 'directory' && renderCreateButtons(node.id, node.name)}
        <button
          title="Переименовать"
          aria-label={`Переименовать «${node.name}»`}
          onClick={() => setEditingId(node.id)}
        >
          <TreeIcon name="rename" />
        </button>
        <button
          title="Удалить"
          aria-label={`Удалить «${node.name}»`}
          onClick={() => handleDelete(node)}
        >
          <TreeIcon name="remove" />
        </button>
      </span>
      {node.kind === 'sheet' && (
        <button
          className={styles.visibility}
          aria-pressed={node.open ?? false}
          title={
            node.open
              ? 'Игроки видят этот лист. Нажмите, чтобы закрыть'
              : 'Игроки не видят этот лист. Нажмите, чтобы открыть'
          }
          aria-label={`Лист «${node.name}» открыт игрокам`}
          onClick={() =>
            onAction({ type: 'node.setOpen', id: node.id, open: !node.open })
          }
        >
          <TreeIcon name={node.open ? 'opened' : 'closed'} />
        </button>
      )}
    </>
  );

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

  const rootExpanded = !collapsed.has(rootId);

  return (
    <nav
      className={styles.tree}
      aria-label="Листы"
      onDragOver={handleRootDragOver}
      onDrop={handleRootDrop}
    >
      <ul className={styles.level}>
        <li>
          <div
            className={styles.row}
            data-drop={dropTarget?.id === rootId ? 'inside' : undefined}
          >
            <button
              className={styles.name}
              aria-expanded={rootExpanded}
              onClick={() => setExpanded(rootId, !rootExpanded)}
            >
              <span className={styles.icon} aria-hidden>
                {rootExpanded ? '▾' : '▸'}
              </span>
              Листы
            </button>
            {isMaster && (
              <span className={styles.rootTools}>
                {renderCreateButtons(null, 'Листы')}
              </span>
            )}
          </div>
          {rootExpanded && renderLevel(null)}
        </li>
      </ul>
    </nav>
  );
}
