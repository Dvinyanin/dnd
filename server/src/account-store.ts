import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NewAccount, User, UserSummary } from '@dnd/shared';
import { checkPassword, hashPassword } from './password.ts';
import { createToken, hashToken } from './tokens.ts';
import { runTransaction } from './transaction.ts';

const day = 24 * 60 * 60 * 1000;

export const sessionMs = 180 * day;

export const passwordResetMs = day;

export type Session = { id: string; user: User };

export type AccountStore = ReturnType<typeof createAccountStore>;

const toUser = (row: Record<string, unknown>): User => ({
  id: String(row.id),
  login: String(row.login),
  name: String(row.name),
  isSystem: row.is_system === 1,
});

export function createAccountStore(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      login TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users (id),
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS password_resets (
      user_id TEXT PRIMARY KEY REFERENCES users (id),
      id TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL
    ) STRICT;
  `);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());

  const insertUser = db.prepare(
    'INSERT INTO users (id, login, name, password, is_system) VALUES (?, ?, ?, ?, ?)',
  );
  const selectByLogin = db.prepare('SELECT * FROM users WHERE login = ?');
  const selectById = db.prepare('SELECT * FROM users WHERE id = ?');
  const selectSystem = db.prepare('SELECT * FROM users WHERE is_system = 1');
  const updateLogin = db.prepare('UPDATE users SET login = ? WHERE id = ?');
  const updateName = db.prepare('UPDATE users SET name = ? WHERE id = ?');
  const updatePassword = db.prepare(
    'UPDATE users SET password = ? WHERE id = ?',
  );
  const insertSession = db.prepare(
    'INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)',
  );
  const selectSession = db.prepare(
    `SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
     WHERE sessions.id = ? AND sessions.expires_at > ?`,
  );
  const deleteSession = db.prepare('DELETE FROM sessions WHERE id = ?');
  const deleteOtherSessions = db.prepare(
    'DELETE FROM sessions WHERE user_id = ? AND id <> ?',
  );

  const selectOrdinary = db.prepare(
    'SELECT id, login, name FROM users WHERE is_system = 0',
  );
  const upsertReset = db.prepare(
    'INSERT OR REPLACE INTO password_resets (user_id, id, expires_at) VALUES (?, ?, ?)',
  );
  const selectReset = db.prepare(
    `SELECT users.* FROM password_resets JOIN users
     ON users.id = password_resets.user_id
     WHERE password_resets.id = ? AND password_resets.expires_at > ?`,
  );
  const deleteReset = db.prepare(
    'DELETE FROM password_resets WHERE user_id = ?',
  );

  const isLoginTaken = (login: string) =>
    selectByLogin.get(login) !== undefined;

  const add = (
    { login, name }: Pick<NewAccount, 'login' | 'name'>,
    passwordHash: string,
    isSystem = false,
  ): User => {
    const id = randomBytes(12).toString('base64url');
    insertUser.run(id, login, name, passwordHash, isSystem ? 1 : 0);
    return { id, login, name, isSystem };
  };

  const savePassword = (
    userId: string,
    passwordHash: string,
    keptSessionId = '',
  ) => {
    updatePassword.run(passwordHash, userId);
    deleteOtherSessions.run(userId, keptSessionId);
    deleteReset.run(userId);
  };

  const getPasswordResetUser = (token: string): User | null => {
    const row = selectReset.get(hashToken(token), Date.now());
    return row ? toUser(row) : null;
  };

  return {
    add,
    isLoginTaken,

    get(id: string): User | null {
      const row = selectById.get(id);
      return row ? toUser(row) : null;
    },

    async check(login: string, password: string): Promise<User | null> {
      const row = selectByLogin.get(login);
      const hash = row ? String(row.password) : undefined;
      return (await checkPassword(password, hash)) && row ? toUser(row) : null;
    },

    async setPassword(userId: string, password: string, sessionId: string) {
      savePassword(userId, await hashPassword(password), sessionId);
    },

    getOrdinaryUsers: (): UserSummary[] =>
      selectOrdinary
        .all()
        .map(({ id, login, name }) => ({
          id: String(id),
          login: String(login),
          name: String(name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru')),

    createPasswordReset(userId: string): string {
      const token = createToken();
      upsertReset.run(userId, hashToken(token), Date.now() + passwordResetMs);
      return token;
    },

    getPasswordResetUser,

    async resetPassword(token: string, password: string): Promise<User | null> {
      if (!getPasswordResetUser(token)) return null;
      const hash = await hashPassword(password);
      return runTransaction(db, () => {
        const user = getPasswordResetUser(token);
        if (user) savePassword(user.id, hash);
        return user;
      });
    },

    rename(userId: string, name: string) {
      updateName.run(name, userId);
    },

    getSystemPasswordHash(): string | null {
      const row = selectSystem.get();
      return row ? String(row.password) : null;
    },

    setSystemUser(login: string, passwordHash: string): User {
      const row = selectSystem.get();
      if (!row) {
        if (isLoginTaken(login)) {
          throw new Error(`The login ${login} belongs to another user`);
        }
        return add({ login, name: login }, passwordHash, true);
      }
      const user = toUser(row);
      if (user.login !== login) {
        if (isLoginTaken(login)) {
          throw new Error(`The login ${login} belongs to another user`);
        }
        updateLogin.run(login, user.id);
      }
      if (row.password !== passwordHash) savePassword(user.id, passwordHash);
      return { ...user, login };
    },

    getSystemUser(): User | null {
      const row = selectSystem.get();
      return row ? toUser(row) : null;
    },

    openSession(userId: string): string {
      const token = createToken();
      insertSession.run(hashToken(token), userId, Date.now() + sessionMs);
      return token;
    },

    getSession(token: string): Session | null {
      const id = hashToken(token);
      const row = selectSession.get(id, Date.now());
      return row ? { id, user: toUser(row) } : null;
    },

    hasSession: (id: string) => selectSession.get(id, Date.now()) !== undefined,

    closeSession(id: string) {
      deleteSession.run(id);
    },
  };
}
