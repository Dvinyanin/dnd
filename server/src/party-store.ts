import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  ActionError,
  applyAction,
  getUsedImageIds,
  restorePartyState,
  type ActionContext,
  type Party,
  type PartyAction,
  type PartyState,
} from '@dnd/shared';

export const maxStateLength = 2_000_000;

export const createPartyId = () => randomBytes(16).toString('base64url');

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
      state: restorePartyState(JSON.parse(String(row.state))),
    };
  }

  return {
    get,

    create(state: PartyState, id = createPartyId()): string {
      insert.run(id, JSON.stringify(state));
      return id;
    },

    apply(id: string, action: PartyAction, context: ActionContext) {
      const party = get(id);
      if (!party) throw new ActionError('not-found');
      const rev = party.rev + 1;
      const after = applyAction(party.state, action, context);
      const state = JSON.stringify(after);
      if (
        state.length > maxStateLength &&
        state.length > JSON.stringify(party.state).length
      ) {
        throw new ActionError('limit');
      }
      update.run(rev, state, id);
      return { rev, before: party.state, after };
    },

    usedImageIds(): Set<string> {
      const ids = new Set<string>();
      for (const row of selectStates.iterate()) {
        const state = restorePartyState(JSON.parse(String(row.state)));
        for (const id of getUsedImageIds(state)) ids.add(id);
      }
      return ids;
    },
  };
}
