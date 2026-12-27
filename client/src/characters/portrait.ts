import { uploadImage, type UploadResult } from '../map/upload-image.ts';

const portraitSize = 256;

export async function uploadPortrait(
  partyId: string,
  file: File,
): Promise<UploadResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, error: 'unsupported' };
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = portraitSize;
  canvas.height = portraitSize;
  canvas
    .getContext('2d')
    ?.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      portraitSize,
      portraitSize,
    );
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.9),
  );
  if (!blob) return { ok: false, error: 'unsupported' };
  return uploadImage(partyId, new File([blob], 'portrait', blob));
}
