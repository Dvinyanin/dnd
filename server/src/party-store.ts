import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  ActionError,
  applyAction,
  type Action,
  type Party,
  type PartyState,
} from '@dnd/shared';

export type PartyStore = ReturnType<typeof openPartyStore>;

export function openPartyStore(dataDir: string) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'dnd.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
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

    close() {
      db.close();
    },
  };
}
