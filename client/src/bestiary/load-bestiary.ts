import type { Monster } from '@dnd/shared';

let loading: Promise<Monster[]> | null = null;

export function loadBestiary(): Promise<Monster[]> {
  loading ??= import('@dnd/shared/bestiary')
    .then(({ bestiary }) => bestiary)
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
