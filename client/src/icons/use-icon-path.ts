import { useEffect, useState } from 'react';

type IconPaths = Partial<Record<string, string>>;

export const iconViewSize = 512;

let loaded: IconPaths | null = null;

let loading: Promise<IconPaths> | null = null;

function loadIconPaths(): Promise<IconPaths> {
  loading ??= import('./icon-paths.json')
    .then((module) => (loaded = module.default))
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

export function useIconPath(id: string | null): string | null {
  const [paths, setPaths] = useState(loaded);
  const isNeeded = id !== null && paths === null;

  useEffect(() => {
    if (!isNeeded) return;
    loadIconPaths().then(setPaths, () => undefined);
  }, [isNeeded]);

  return (id !== null && (paths ?? loaded)?.[id]) || null;
}
