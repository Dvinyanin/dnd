import { loginSchema, passwordSchema, type User } from '@dnd/shared';
import type { AccountStore } from './account-store.ts';
import { checkPassword, hashPassword, isPasswordHash } from './password.ts';
import { createToken } from './tokens.ts';

export type SystemUser = { login: string } & (
  | { password: string }
  | { passwordHash: string }
);

async function getHash(input: SystemUser, currentHash: string | null) {
  if ('passwordHash' in input) {
    if (!isPasswordHash(input.passwordHash)) {
      throw new Error('ADMIN_PASSWORD_HASH is not made by hash-password');
    }
    return input.passwordHash;
  }
  const password = passwordSchema.safeParse(input.password);
  if (!password.success) {
    throw new Error('ADMIN_PASSWORD must have at least 8 characters');
  }
  return currentHash && (await checkPassword(password.data, currentHash))
    ? currentHash
    : hashPassword(password.data);
}

export async function setUpSystemUser(
  accounts: AccountStore,
  input: SystemUser | undefined,
): Promise<User> {
  if (input) {
    const login = loginSchema.safeParse(input.login);
    if (!login.success) throw new Error('ADMIN_LOGIN is not a valid login');
    const hash = await getHash(input, accounts.getSystemPasswordHash());
    return accounts.setSystemUser(login.data, hash);
  }

  const existing = accounts.getSystemUser();
  if (existing) return existing;
  const generated = { login: 'admin', password: createToken().slice(0, 16) };
  const user = accounts.setSystemUser(
    generated.login,
    await hashPassword(generated.password),
  );
  console.log(
    `System user created: login ${generated.login}, password ${generated.password}`,
  );
  return user;
}
