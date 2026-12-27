import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';

const app = await createApp({
  dataDir:
    process.env.DATA_DIR ??
    fileURLToPath(new URL('../../data', import.meta.url)),
});
const address = await app.listen({
  host: process.env.HOST ?? 'localhost',
  port: Number(process.env.PORT ?? 3000),
});

console.log(`Server: ${address}`);
