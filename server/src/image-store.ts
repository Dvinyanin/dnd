import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export type ImageLimits = {
  fileBytes: number;
  partyBytes: number;
  totalBytes: number;
};

export type ImageErrorCode = 'too-large' | 'unsupported' | 'storage-full';

export class ImageError extends Error {
  readonly code: ImageErrorCode;

  constructor(code: ImageErrorCode) {
    super(code);
    this.code = code;
  }
}

export type ImageStore = ReturnType<typeof createImageStore>;

export function limitBytes(max: number) {
  let size = 0;
  const stream = new Transform({
    transform(chunk: Buffer, _, done) {
      size += chunk.length;
      if (size > max) done(new ImageError('too-large'));
      else done(null, chunk);
    },
  });
  return { stream, size: () => size };
}

async function detectType(path: string): Promise<string> {
  const file = await open(path);
  try {
    const { buffer } = await file.read(Buffer.alloc(12), 0, 12, 0);
    if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
      return 'image/png';
    }
    if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
    if (
      buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
      buffer.subarray(8, 12).toString('latin1') === 'WEBP'
    ) {
      return 'image/webp';
    }
    throw new ImageError('unsupported');
  } finally {
    await file.close();
  }
}

export function createImageStore(
  db: DatabaseSync,
  dataDir: string,
  limits: ImageLimits,
) {
  const directory = join(dataDir, 'images');
  mkdirSync(directory, { recursive: true });
  db.exec(`
    CREATE TABLE IF NOT EXISTS images (
      id TEXT PRIMARY KEY,
      party_id TEXT NOT NULL,
      type TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    ) STRICT;
  `);

  const insert = db.prepare(
    'INSERT INTO images (id, party_id, type, size, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const select = db.prepare(
    'SELECT party_id, type, size FROM images WHERE id = ?',
  );
  const selectOlder = db.prepare('SELECT id FROM images WHERE created_at <= ?');
  const remove = db.prepare('DELETE FROM images WHERE id = ?');
  const sumAll = db.prepare(
    'SELECT COALESCE(SUM(size), 0) AS size FROM images',
  );
  const sumParty = db.prepare(
    'SELECT COALESCE(SUM(size), 0) AS size FROM images WHERE party_id = ?',
  );

  const pathOf = (id: string) => join(directory, id);

  const checkSpace = (partyId: string, size: number) => {
    if (
      Number(sumParty.get(partyId)?.size) + size > limits.partyBytes ||
      Number(sumAll.get()?.size) + size > limits.totalBytes
    ) {
      throw new ImageError('storage-full');
    }
  };

  const removeFile = async (id: string) => {
    remove.run(id);
    await rm(pathOf(id), { force: true });
  };

  return {
    limits,

    checkSpace,

    async add(
      partyId: string,
      source: Readable,
      declaredSize: number,
      maxBytes = limits.fileBytes,
    ): Promise<string> {
      if (declaredSize > maxBytes) throw new ImageError('too-large');
      checkSpace(partyId, declaredSize);
      const id = randomBytes(16).toString('base64url');
      const temporaryPath = `${pathOf(id)}.part`;
      const limiter = limitBytes(maxBytes);
      try {
        await pipeline(
          source,
          limiter.stream,
          createWriteStream(temporaryPath),
        );
        const type = await detectType(temporaryPath);
        checkSpace(partyId, limiter.size());
        await rename(temporaryPath, pathOf(id));
        insert.run(id, partyId, type, limiter.size(), Date.now());
        return id;
      } catch (error) {
        await rm(temporaryPath, { force: true });
        throw error;
      }
    },

    get(id: string) {
      const row = select.get(id);
      if (!row) return null;
      return {
        partyId: String(row.party_id),
        type: String(row.type),
        size: Number(row.size),
        stream: () => createReadStream(pathOf(id)),
      };
    },

    async removeUnused(usedIds: Set<string>, minAgeMs: number) {
      for (const row of selectOlder.all(Date.now() - minAgeMs)) {
        const id = String(row.id);
        if (!usedIds.has(id)) await removeFile(id);
      }
    },

    async remove(ids: string[]) {
      for (const id of ids) await removeFile(id);
    },
  };
}
