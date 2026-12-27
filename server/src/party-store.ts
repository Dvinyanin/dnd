import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ActionError,
  applyAction,
  type Action,
  type Party,
  type PartyState,
} from '@dnd/shared';

export type PartyStore = ReturnType<typeof createPartyStore>;

export function createPartyStore(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS parties (
      id TEXT PRIMARY KEY,
      rev INTEGER NOT NULL,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
  `);

  const insert = db.prepare(
    'INSERT INTO parties (id, rev, state) VALUES (?, 0, ?)',
  );
  const select = db.prepare('SELECT rev, state FROM parties WHERE id = ?');
  const selectStates = db.prepare('SELECT state FROM parties');
  const update = db.prepare(
    'UPDATE parties SET rev = ?, state = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
  );

  function get(id: string): Party | null {
    const row = select.get(id);
    if (!row) return null;
    return {
      rev: Number(row.rev),
      state: JSON.parse(String(row.state)) as PartyState,
    };
  }

  return {
    get,

    create(name: string): string {
      const id = randomBytes(16).toString('base64url');
      const state: PartyState = { name, nodes: [] };
      insert.run(id, JSON.stringify(state));
      return id;
    },

    apply(id: string, action: Action): number {
      const party = get(id);
      if (!party) throw new ActionError('not-found');
      const rev = party.rev + 1;
      update.run(rev, JSON.stringify(applyAction(party.state, action)), id);
      return rev;
    },

    usedImageIds(): Set<string> {
      const ids = new Set<string>();
      for (const row of selectStates.iterate()) {
        const { nodes } = JSON.parse(String(row.state)) as PartyState;
        for (const node of nodes) if (node.map) ids.add(node.map.image.id);
      }
      return ids;
    },
  };
}
