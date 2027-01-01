import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ConnectedUser, Cursor } from '@dnd/shared';
import Konva from 'konva';
import { Group, Label, Layer, Path, Tag, Text } from 'react-konva';
import { getCursorColor } from '../party/cursor-color.ts';
import type { CursorStore } from '../party/cursor-store.ts';
import { createMotionTrack } from './motion-track.ts';

type CursorShapeProps = {
  cursor: Cursor;
  name: string;
  color: string;
  pixelsPerFoot: number;
};

type CursorsLayerProps = {
  store: CursorStore;
  users: ConnectedUser[];
  sheetId: string;
  pixelsPerFoot: number;
};

function CursorShape({ cursor, name, color, pixelsPerFoot }: CursorShapeProps) {
  const ref = useRef<Konva.Group>(null);
  const [start] = useState({ x: cursor.x, y: cursor.y });
  const [track] = useState(() => createMotionTrack(['x', 'y']));

  useEffect(() => {
    track.add(cursor, performance.now());
    const node = ref.current;
    if (!node) return;
    const animation = new Konva.Animation(() => {
      const state = track.getState(performance.now());
      if (!state) return false;
      node.position(state.values);
      if (!state.isMoving) animation.stop();
      return true;
    }, node.getLayer());
    animation.start();
    return () => {
      animation.stop();
    };
  }, [cursor, track]);

  return (
    <Group
      ref={ref}
      name="cursor"
      {...start}
      scaleX={1 / pixelsPerFoot}
      scaleY={1 / pixelsPerFoot}
    >
      <Path
        data="M0 0L16 8.3L9 10.2L5.4 17.5Z"
        fill={color}
        stroke="#14171c"
        strokeWidth={1.5}
        lineJoin="round"
      />
      <Label x={13} y={16}>
        <Tag fill={color} cornerRadius={4} />
        <Text
          text={name}
          padding={4}
          fontFamily="system-ui, sans-serif"
          fontSize={12}
          fill="#14171c"
        />
      </Label>
    </Group>
  );
}

export function CursorsLayer({
  store,
  users,
  sheetId,
  pixelsPerFoot,
}: CursorsLayerProps) {
  const cursors = useSyncExternalStore(store.subscribe, store.getAll);
  return (
    <Layer listening={false}>
      {users.map(({ id, userId, name }) => {
        const cursor = cursors[id];
        if (cursor?.sheetId !== sheetId) return null;
        return (
          <CursorShape
            key={id}
            cursor={cursor}
            name={name}
            color={getCursorColor(userId)}
            pixelsPerFoot={pixelsPerFoot}
          />
        );
      })}
    </Layer>
  );
}
