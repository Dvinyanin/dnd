import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import type { SystemUser } from './system-user.ts';

function getSystemUser(): SystemUser | undefined {
  const { ADMIN_LOGIN, ADMIN_PASSWORD, ADMIN_PASSWORD_HASH } = process.env;
  const login = ADMIN_LOGIN || 'admin';
  if (ADMIN_PASSWORD_HASH) return { login, passwordHash: ADMIN_PASSWORD_HASH };
  return ADMIN_PASSWORD ? { login, password: ADMIN_PASSWORD } : undefined;
}

const app = await createApp({
  systemUser: getSystemUser(),
  dataDir:
    process.env.DATA_DIR ??
    fileURLToPath(new URL('../../data', import.meta.url)),
});
const address = await app.listen({
  host: process.env.HOST ?? 'localhost',
  port: Number(process.env.PORT ?? 3000),
});

console.log(`Server: ${address}`);
