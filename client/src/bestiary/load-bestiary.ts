import { loadOnce } from '../load-once.ts';

export const loadBestiary = loadOnce(async () => {
  const { bestiary } = await import('@dnd/shared/bestiary');
  return bestiary;
});
