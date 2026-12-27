import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import type { Action, PartyState } from '@dnd/shared';
import { afterEach, beforeEach, expect, test } from 'vite-plus/test';
import { ZipFile } from 'yazl';
import { createApp } from './app.ts';
import { openSocket, signInAsSystem, systemUser } from './test-users.ts';

const imageLimits = { fileBytes: 1000, partyBytes: 1500, totalBytes: 4000 };

const png = (size: number) =>
  Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex')], size);

let dataDir: string;
let app: Awaited<ReturnType<typeof createApp>>;
let address: string;
let cookie: string;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'dnd-archive-'));
  app = await createApp({ dataDir, imageLimits, systemUser });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
  ({ cookie } = await signInAsSystem(address));
});

afterEach(async () => {
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
});

async function changeParty(
  partyId: string,
  actions: Action[] = [],
): Promise<PartyState> {
  const socket = openSocket(address, cookie);
  try {
    const clientId = 'client-0001';
    await socket.emitWithAck('join', partyId, clientId);
    for (const action of actions) {
      expect(await socket.emitWithAck('act', action)).toEqual({ ok: true });
    }
    const joined = await socket.emitWithAck('join', partyId, clientId);
    if (!joined.ok) throw new Error(joined.error);
    return joined.party.state;
  } finally {
    socket.disconnect();
  }
}

async function createParty(name: string, imageSize: number) {
  const created = await app.inject({
    method: 'POST',
    url: '/api/parties',
    headers: { cookie },
    payload: { name },
  });
  const partyId = created.json<{ id: string }>().id;
  const uploaded = await app.inject({
    method: 'POST',
    url: `/api/parties/${partyId}/images`,
    headers: { cookie, 'Content-Type': 'image/png' },
    payload: png(imageSize),
  });
  const image = { ...uploaded.json<{ id: string }>(), width: 10, height: 10 };
  const id = 'sheet-0001';
  const state = await changeParty(partyId, [
    { type: 'node.create', id, parentId: null, kind: 'sheet', name: 'Пещера' },
    { type: 'map.setImage', id, image },
    { type: 'dice.roll', dice: { count: 2, sides: 6, modifier: 1 } },
  ]);
  return { partyId, state, imageId: image.id };
}

const exportParty = (partyId: string) =>
  app.inject({
    url: `/api/parties/${partyId}/export`,
    headers: { cookie },
  });

const importParty = (payload: Buffer) =>
  app.inject({
    method: 'POST',
    url: '/api/parties/import',
    headers: { cookie, 'Content-Type': 'application/zip' },
    payload,
  });

function createZip(files: Record<string, Buffer>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [name, content] of Object.entries(files)) {
    zip.addBuffer(content, name);
  }
  zip.end();
  return buffer(zip.outputStream);
}

test('an exported party is imported as a new one with its own images', async () => {
  const { partyId, state, imageId } = await createParty('Топи: часть 1', 700);
  const exported = await exportParty(partyId);
  expect(exported.statusCode).toBe(200);
  expect(exported.headers['content-disposition']).toContain(
    encodeURIComponent('Топи_ часть 1.zip'),
  );

  const imported = await importParty(exported.rawPayload);
  expect(imported.statusCode).toBe(201);
  const { id: newPartyId } = imported.json<{ id: string }>();
  expect(newPartyId).not.toBe(partyId);

  const copy = await changeParty(newPartyId);
  const newImageId = copy.nodes[0]?.map?.image?.id ?? '';
  expect(newImageId).not.toBe(imageId);
  expect(
    JSON.parse(JSON.stringify(copy).replaceAll(newImageId, imageId)),
  ).toEqual(state);
  const image = await app.inject({
    url: `/api/images/${newImageId}`,
    headers: { cookie },
  });
  expect(image.rawPayload).toEqual(png(700));
  expect(await readdir(dataDir)).not.toContain('import.part');
});

test('a missing party has nothing to export', async () => {
  expect((await exportParty('missing-party')).statusCode).toBe(404);
});

test('damaged and foreign files are rejected', async () => {
  const { partyId } = await createParty('Party', 700);
  const { rawPayload } = await exportParty(partyId);
  const foreign = await createZip({ 'readme.txt': Buffer.from('Hello') });
  const damaged = rawPayload.subarray(0, rawPayload.length - 100);
  for (const file of [Buffer.from('not a zip'), foreign, damaged]) {
    const response = await importParty(file);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid' });
  }
  expect(await readdir(dataDir)).not.toContain('import.part');
});

test('images of a rejected file are removed', async () => {
  const names = ['image-0001', 'image-0002'];
  const state = {
    name: 'Party',
    nodes: names.map((id, index) => ({
      id: `sheet-000${index}`,
      parentId: null,
      kind: 'sheet',
      name: id,
      map: { widthFeet: 100, image: { id, width: 1, height: 1 } },
    })),
  };
  const party = { format: 'dnd-party', version: 1, state };
  const pack = (second: Buffer) =>
    createZip({
      'party.json': Buffer.from(JSON.stringify(party)),
      'images/image-0001.png': png(300),
      'images/image-0002.png': second,
      'images/unused-0001.png': png(300),
      'images/nested/image-0001.png': png(300),
    });
  const folder = join(dataDir, 'images');

  const unsupported = await importParty(await pack(Buffer.from('text')));
  expect(unsupported.statusCode).toBe(415);
  expect(await readdir(folder)).toEqual([]);

  const tooLarge = await importParty(await pack(png(1001)));
  expect(tooLarge.statusCode).toBe(413);
  expect(await readdir(folder)).toEqual([]);

  expect((await importParty(await pack(png(300)))).statusCode).toBe(201);
  expect(await readdir(folder)).toHaveLength(2);
});
