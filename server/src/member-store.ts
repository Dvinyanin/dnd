import type { DatabaseSync } from 'node:sqlite';
import type { InviteInfo, Member, PartySummary } from '@dnd/shared';
import { createToken, hashToken } from './tokens.ts';

const inviteMs = 7 * 24 * 60 * 60 * 1000;

export type Invite = InviteInfo & { partyId: string | null };

export type MemberStore = ReturnType<typeof createMemberStore>;

const toMember = (row: Record<string, unknown>): Member => ({
  id: String(row.id),
  name: String(row.name),
  isOwner: row.is_owner === 1,
  isMaster: row.is_master === 1,
});

export function createMemberStore(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      party_id TEXT NOT NULL REFERENCES parties (id),
      user_id TEXT NOT NULL REFERENCES users (id),
      is_owner INTEGER NOT NULL,
      is_master INTEGER NOT NULL,
      agent_key TEXT UNIQUE,
      PRIMARY KEY (party_id, user_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS members_user ON members (user_id);
    CREATE TABLE IF NOT EXISTS invites (
      id TEXT PRIMARY KEY,
      party_id TEXT REFERENCES parties (id),
      created_by TEXT NOT NULL REFERENCES users (id),
      expires_at INTEGER NOT NULL
    ) STRICT;
  `);
  db.prepare('DELETE FROM invites WHERE expires_at <= ?').run(Date.now());

  const memberFields =
    'users.id, users.name, members.is_owner, members.is_master';
  const insert = db.prepare(
    'INSERT INTO members (party_id, user_id, is_owner, is_master) VALUES (?, ?, ?, ?)',
  );
  const select = db.prepare(
    `SELECT ${memberFields} FROM members JOIN users ON users.id = members.user_id
     WHERE members.party_id = ? AND members.user_id = ?`,
  );
  const selectAll = db.prepare(
    `SELECT ${memberFields} FROM members JOIN users ON users.id = members.user_id
     WHERE members.party_id = ?
     ORDER BY members.is_owner DESC, members.rowid`,
  );
  const selectParties = db.prepare(
    `SELECT parties.id, json_extract(parties.state, '$.name') AS name,
       members.is_owner, members.is_master
     FROM members JOIN parties ON parties.id = members.party_id
     WHERE members.user_id = ?
     ORDER BY parties.updated_at DESC`,
  );
  const updateMaster = db.prepare(
    'UPDATE members SET is_master = ? WHERE party_id = ? AND user_id = ?',
  );
  const remove = db.prepare(
    'DELETE FROM members WHERE party_id = ? AND user_id = ? AND is_owner = 0',
  );
  const adopt = db.prepare(
    `INSERT INTO members (party_id, user_id, is_owner, is_master)
     SELECT id, ?, 1, 1 FROM parties
     WHERE id NOT IN (SELECT party_id FROM members WHERE is_owner = 1)`,
  );
  const updateAgentKey = db.prepare(
    'UPDATE members SET agent_key = ? WHERE party_id = ? AND user_id = ?',
  );
  const selectByAgentKey = db.prepare(
    `SELECT ${memberFields} FROM members JOIN users ON users.id = members.user_id
     WHERE members.party_id = ? AND members.agent_key = ?`,
  );
  const insertInvite = db.prepare(
    'INSERT INTO invites (id, party_id, created_by, expires_at) VALUES (?, ?, ?, ?)',
  );
  const selectInvite = db.prepare(
    `SELECT invites.party_id, users.name AS invited_by,
       json_extract(parties.state, '$.name') AS party_name
     FROM invites JOIN users ON users.id = invites.created_by
     LEFT JOIN parties ON parties.id = invites.party_id
     WHERE invites.id = ? AND invites.expires_at > ?`,
  );
  const deleteInvite = db.prepare('DELETE FROM invites WHERE id = ?');

  const get = (partyId: string, userId: string): Member | null => {
    const row = select.get(partyId, userId);
    return row ? toMember(row) : null;
  };

  return {
    get,

    getAll: (partyId: string): Member[] => selectAll.all(partyId).map(toMember),

    getParties: (userId: string): PartySummary[] =>
      selectParties.all(userId).map(toMember),

    addOwner(partyId: string, userId: string) {
      insert.run(partyId, userId, 1, 1);
    },

    addPlayer(partyId: string, userId: string) {
      if (!get(partyId, userId)) insert.run(partyId, userId, 0, 0);
    },

    adoptParties(userId: string) {
      adopt.run(userId);
    },

    setMaster(partyId: string, userId: string, isMaster: boolean): boolean {
      const { changes } = updateMaster.run(isMaster ? 1 : 0, partyId, userId);
      return changes === 1;
    },

    remove: (partyId: string, userId: string): boolean =>
      remove.run(partyId, userId).changes === 1,

    createAgentKey(partyId: string, userId: string): string {
      const key = createToken();
      updateAgentKey.run(hashToken(key), partyId, userId);
      return key;
    },

    getByAgentKey(partyId: string, key: string): Member | null {
      const row = selectByAgentKey.get(partyId, hashToken(key));
      return row ? toMember(row) : null;
    },

    createInvite(userId: string, partyId: string | null): string {
      const token = createToken();
      const expiresAt = Date.now() + inviteMs;
      insertInvite.run(hashToken(token), partyId, userId, expiresAt);
      return token;
    },

    getInvite(token: string): Invite | null {
      const row = selectInvite.get(hashToken(token), Date.now());
      if (!row) return null;
      return {
        partyId: row.party_id === null ? null : String(row.party_id),
        partyName: row.party_name === null ? null : String(row.party_name),
        invitedBy: String(row.invited_by),
      };
    },

    deleteInvite(token: string) {
      deleteInvite.run(hashToken(token));
    },
  };
}
