import { useEffect, useRef, useState } from 'react';
import type { LiveArea } from '@dnd/shared';
import type { Area } from './camera.ts';
import { createMotionTrack } from './motion-track.ts';

const createTrack = () => createMotionTrack(['x', 'y', 'width', 'height']);

export function useSmoothArea(
  userId: string | null,
  area: LiveArea | null,
): Area | null {
  const track = useRef(createTrack());
  const [shown, setShown] = useState<Area | null>(null);

  useEffect(
    () => () => {
      track.current = createTrack();
      setShown(null);
    },
    [userId],
  );

  useEffect(() => {
    if (!userId || !area) return;
    track.current.add(area, performance.now());
    let frame = 0;
    const update = () => {
      const state = track.current.getState(performance.now());
      if (!state) return;
      setShown(state.values);
      if (state.isMoving) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [userId, area]);

  return area && (shown ?? area);
}
