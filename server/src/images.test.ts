import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, expect, test } from 'vite-plus/test';
import { createApp } from './app.ts';
import { createImageStore } from './image-store.ts';
import { systemUser } from './test-users.ts';

const imageLimits = { fileBytes: 1000, partyBytes: 1500, totalBytes: 2000 };

const png = (size: number) =>
  Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex')], size);

let dataDir: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'dnd-test-'));
  app = await createApp({ dataDir, imageLimits, systemUser });
  const signedIn = await app.inject({
    method: 'POST',
    url: '/api/sign-in',
    payload: systemUser,
  });
  cookie = String(signedIn.headers['set-cookie']).split(';')[0] ?? '';
});

afterEach(async () => {
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
});

async function createParty() {
  const response = await app.inject({
    method: 'POST',
    url: '/api/parties',
    headers: { cookie },
    payload: { name: 'Party' },
  });
  return response.json<{ id: string }>().id;
}

function upload(partyId: string, payload: Buffer) {
  return app.inject({
    method: 'POST',
    url: `/api/parties/${partyId}/images`,
    headers: { cookie, 'Content-Type': 'image/png' },
    payload,
  });
}

test('an uploaded image can be downloaded', async () => {
  const uploaded = await upload(await createParty(), png(500));
  expect(uploaded.statusCode).toBe(201);

  const { id } = uploaded.json<{ id: string }>();
  const downloaded = await app.inject({
    url: `/api/images/${id}`,
    headers: { cookie },
  });
  expect(downloaded.headers['content-type']).toBe('image/png');
  expect(downloaded.rawPayload).toEqual(png(500));
});

test('a file that is not an image is rejected and not kept', async () => {
  const response = await upload(await createParty(), Buffer.from('<script>'));
  expect(response.statusCode).toBe(415);
  expect(await readdir(join(dataDir, 'images'))).toEqual([]);
});

test('an unknown party cannot get images', async () => {
  expect((await upload('missing', png(500))).statusCode).toBe(404);
});

test('a file over the limit is rejected', async () => {
  expect((await upload(await createParty(), png(1001))).statusCode).toBe(413);
});

test('a file larger than declared is cut off and not kept', async () => {
  const db = new DatabaseSync(':memory:');
  const images = createImageStore(db, join(dataDir, 'other'), imageLimits);
  const source = Readable.from([png(600), png(600)]);

  await expect(images.add('party', source, 600)).rejects.toThrow('too-large');
  expect(await readdir(join(dataDir, 'other', 'images'))).toEqual([]);
  db.close();
});

test('space is limited for a party and for the whole server', async () => {
  const first = await createParty();
  const second = await createParty();
  expect((await upload(first, png(900))).statusCode).toBe(201);
  expect((await upload(first, png(900))).statusCode).toBe(507);
  expect((await upload(second, png(900))).statusCode).toBe(201);
  expect((await upload(await createParty(), png(900))).statusCode).toBe(507);
});

test('only unused images are cleaned up', async () => {
  const db = new DatabaseSync(':memory:');
  const images = createImageStore(db, join(dataDir, 'other'), imageLimits);
  const used = await images.add('party', Readable.from([png(100)]), 100);
  const unused = await images.add('party', Readable.from([png(100)]), 100);

  await images.removeUnused(new Set([used]), 60_000);
  expect(images.get(unused)).not.toBeNull();

  await images.removeUnused(new Set([used]), 0);
  expect(images.get(used)).not.toBeNull();
  expect(images.get(unused)).toBeNull();
  expect(await readdir(join(dataDir, 'other', 'images'))).toEqual([used]);
  db.close();
});

test('the server stops right after sending an image', async () => {
  const uploaded = await upload(await createParty(), png(500));
  const { id } = uploaded.json<{ id: string }>();
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  await (
    await fetch(`${address}/api/images/${id}`, { headers: { cookie } })
  ).arrayBuffer();

  const start = performance.now();
  await app.close();
  expect(performance.now() - start).toBeLessThan(3000);
});
