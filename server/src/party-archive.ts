import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import {
  getUsedImageIds,
  readPartyFile,
  replaceImageIds,
  writePartyFile,
  type PartyState,
} from '@dnd/shared';
import { openPromise } from 'yauzl';
import { ZipFile } from 'yazl';
import { ImageError, limitBytes, type ImageStore } from './image-store.ts';
import {
  createPartyId,
  maxStateLength,
  type PartyStore,
} from './party-store.ts';

const stateFileName = 'party.json';
const maxStateBytes = maxStateLength * 4;
const maxEntries = 20_000;

const extensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export class ArchiveError extends Error {}

export function writeArchive(state: PartyState, images: ImageStore): Readable {
  const zip = new ZipFile();
  const output = new PassThrough();
  let current: Readable | undefined;

  zip.on('error', (error: Error) => output.destroy(error));
  output.on('close', () => current?.destroy());
  zip.outputStream.pipe(output);

  zip.addBuffer(Buffer.from(writePartyFile(state)), stateFileName);
  for (const id of new Set(getUsedImageIds(state))) {
    const image = images.get(id);
    if (!image) continue;
    zip.addReadStreamLazy(
      `images/${id}.${extensions[image.type]}`,
      { compress: false, size: image.size },
      (done) => {
        current = image.stream();
        done(null, current);
      },
    );
  }
  zip.end();
  return output;
}

async function readImages(
  path: string,
  partyId: string,
  images: ImageStore,
  addedIds: string[],
): Promise<PartyState> {
  const stateZip = await openPromise(path, { lazyEntries: true });
  let state: PartyState | null = null;
  try {
    if (stateZip.entryCount > maxEntries) throw new ArchiveError();
    for await (const entry of stateZip.eachEntry()) {
      if (entry.fileName !== stateFileName) continue;
      if (entry.uncompressedSize > maxStateBytes) throw new ArchiveError();
      const content = await buffer(await stateZip.openReadStreamPromise(entry));
      state = readPartyFile(content.toString('utf8'));
      break;
    }
  } finally {
    stateZip.close();
  }
  if (!state) throw new ArchiveError();

  const newIds = new Map<string, string>();
  const usedIds = new Set(getUsedImageIds(state));
  const imageZip = await openPromise(path, { lazyEntries: true });
  try {
    for await (const entry of imageZip.eachEntry()) {
      const id = /^images\/([\w-]+)\.\w+$/.exec(entry.fileName)?.[1];
      if (!id || !usedIds.has(id) || newIds.has(id)) continue;
      const newId = await images.add(
        partyId,
        await imageZip.openReadStreamPromise(entry),
        entry.uncompressedSize,
      );
      addedIds.push(newId);
      newIds.set(id, newId);
    }
  } finally {
    imageZip.close();
  }
  return replaceImageIds(state, newIds);
}

export async function importArchive(
  source: Readable,
  declaredSize: number,
  dataDir: string,
  parties: PartyStore,
  images: ImageStore,
): Promise<string> {
  const maxBytes = images.limits.partyBytes + maxStateBytes;
  if (declaredSize > maxBytes) throw new ImageError('too-large');
  const path = join(dataDir, 'import.part');
  const partyId = createPartyId();
  const addedIds: string[] = [];
  try {
    images.checkSpace(
      partyId,
      Math.min(declaredSize, images.limits.partyBytes),
    );
    await pipeline(
      source,
      limitBytes(maxBytes).stream,
      createWriteStream(path),
    );
    const state = await readImages(path, partyId, images, addedIds);
    if (JSON.stringify(state).length > maxStateLength) throw new ArchiveError();
    parties.create(state, partyId);
    return partyId;
  } catch (error) {
    await images.remove(addedIds);
    if (error instanceof ImageError || error instanceof ArchiveError) {
      throw error;
    }
    if (error instanceof Error && 'syscall' in error) throw error;
    throw new ArchiveError('damaged', { cause: error });
  } finally {
    await rm(path, { force: true });
  }
}
