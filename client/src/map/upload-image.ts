import { maxImageBytes, type MapImage } from '@dnd/shared';

export type UploadError =
  'too-large' | 'unsupported' | 'storage-full' | 'too-often' | 'failed';

export type UploadResult =
  { ok: true; image: MapImage } | { ok: false; error: UploadError };

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];

const errorsByStatus: Partial<Record<number, UploadError>> = {
  413: 'too-large',
  415: 'unsupported',
  429: 'too-often',
  507: 'storage-full',
};

async function readSize(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

export async function uploadImage(
  partyId: string,
  file: File,
): Promise<UploadResult> {
  if (!imageTypes.includes(file.type)) {
    return { ok: false, error: 'unsupported' };
  }
  if (file.size > maxImageBytes) return { ok: false, error: 'too-large' };
  const size = await readSize(file);
  if (!size) return { ok: false, error: 'unsupported' };

  try {
    const response = await fetch(`/api/parties/${partyId}/images`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    });
    if (!response.ok) {
      return { ok: false, error: errorsByStatus[response.status] ?? 'failed' };
    }
    const { id } = (await response.json()) as { id: string };
    return { ok: true, image: { id, ...size } };
  } catch {
    return { ok: false, error: 'failed' };
  }
}
