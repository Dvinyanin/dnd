import { loadOnce } from '../load-once.ts';

export const loadSpells = loadOnce(async () => {
  const { spells } = await import('@dnd/shared/spells');
  return spells;
});
