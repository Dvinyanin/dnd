import { useEffect, useRef, type PointerEvent } from 'react';
import type { SendCursor } from '../party/party-connection.ts';
import type { Camera, Point } from './camera.ts';

export function useOwnCursor(
  sheetId: string,
  camera: Camera | null,
  widthFeet: number,
  sendCursor: SendCursor,
) {
  const pointer = useRef<Point | null>(null);
  const { x = 0, y = 0, zoom = 0 } = camera ?? {};

  const send = () => {
    const point = pointer.current;
    if (!point || zoom === 0) return sendCursor(null);
    const pixelsPerFoot = zoom / widthFeet;
    sendCursor({
      sheetId,
      x: (point.x - x) / pixelsPerFoot,
      y: (point.y - y) / pixelsPerFoot,
      time: performance.now(),
    });
  };
  const sendLatest = useRef(send);

  useEffect(() => {
    sendLatest.current = send;
  });

  useEffect(() => {
    if (pointer.current) sendLatest.current();
  }, [x, y, zoom, widthFeet]);

  useEffect(() => () => sendCursor(null), [sendCursor]);

  return {
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const box = event.currentTarget.getBoundingClientRect();
      pointer.current =
        event.target instanceof HTMLCanvasElement
          ? { x: event.clientX - box.left, y: event.clientY - box.top }
          : null;
      send();
    },
    onPointerLeave() {
      pointer.current = null;
      send();
    },
  };
}
