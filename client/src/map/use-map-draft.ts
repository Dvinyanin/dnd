import { useEffect, useRef, useState } from 'react';
import type { Grid, SheetMap } from '@dnd/shared';

export type MapChanges = {
  widthFeet?: number;
  grid?: Partial<Grid>;
};

const saveDelay = 200;

const merge = (current: MapChanges | null, next: MapChanges): MapChanges => ({
  ...current,
  ...next,
  grid: { ...current?.grid, ...next.grid },
});

export function useMapDraft(
  map: SheetMap,
  save: (changes: MapChanges, onSettled: () => void) => void,
) {
  const [draft, setDraft] = useState<MapChanges | null>(null);
  const unsaved = useRef<MapChanges | null>(null);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (!draft || unsaved.current !== draft) return;
    const timer = setTimeout(() => {
      unsaved.current = null;
      saveRef.current(draft, () => {
        setDraft((current) => (current === draft ? null : current));
      });
    }, saveDelay);
    return () => clearTimeout(timer);
  }, [draft]);

  useEffect(
    () => () => {
      if (unsaved.current) saveRef.current(unsaved.current, () => {});
    },
    [],
  );

  const change = (changes: MapChanges) => {
    const next = merge(draft, changes);
    unsaved.current = next;
    setDraft(next);
  };

  return {
    map: {
      ...map,
      widthFeet: draft?.widthFeet ?? map.widthFeet,
      grid: { ...map.grid, ...draft?.grid },
    },
    change,
  };
}
