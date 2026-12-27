import { useCallback, useState } from 'react';
import type { LogEntry } from '@dnd/shared';
import { createThrow, type DiceThrow } from './dice-throw.ts';

const storageKey = 'dice-animation';

const maxWaiting = 3;

function readIsAnimated(): boolean {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return saved === 'on';
  } catch {
    return true;
  }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useDiceThrows() {
  const [isAnimated, setIsAnimated] = useState(readIsAnimated);
  const [queue, setQueue] = useState<DiceThrow[]>([]);
  const [stoppedId, setStoppedId] = useState<number | null>(null);

  const add = useCallback(
    (entries: LogEntry[]) => {
      const added = createThrow(entries);
      if (!added || !isAnimated || document.hidden) return;
      setQueue(([current, ...waiting]) =>
        current
          ? [current, ...[...waiting, added].slice(-maxWaiting)]
          : [added],
      );
    },
    [isAnimated],
  );

  const end = useCallback(
    (id: number) => setQueue((items) => items.filter((item) => item.id !== id)),
    [],
  );

  const changeIsAnimated = (value: boolean) => {
    setIsAnimated(value);
    if (!value) setQueue([]);
    try {
      localStorage.setItem(storageKey, value ? 'on' : 'off');
    } catch {
      return;
    }
  };

  const rollingIds: ReadonlySet<number> = new Set(
    queue
      .filter(({ id }) => id !== stoppedId)
      .flatMap(({ entries }) => entries.map(({ id }) => id)),
  );

  return {
    current: queue[0],
    hasNext: queue.length > 1,
    rollingIds,
    isAnimated,
    changeIsAnimated,
    add,
    stop: setStoppedId,
    end,
  };
}
