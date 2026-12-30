import type { Cursor } from '@dnd/shared';

export type Cursors = Readonly<Record<string, Cursor>>;

export type CursorStore = ReturnType<typeof createCursorStore>;

export function createCursorStore() {
  let cursors: Cursors = {};
  const listeners = new Set<() => void>();

  const change = (next: Cursors) => {
    cursors = next;
    for (const listener of listeners) listener();
  };

  return {
    getAll: () => cursors,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(clientId: string, cursor: Cursor | null) {
      const { [clientId]: previous, ...others } = cursors;
      if (cursor) change({ ...cursors, [clientId]: cursor });
      else if (previous) change(others);
    },
    keepOnly(clientIds: ReadonlySet<string>) {
      const entries = Object.entries(cursors);
      const kept = entries.filter(([id]) => clientIds.has(id));
      if (kept.length < entries.length) change(Object.fromEntries(kept));
    },
  };
}
