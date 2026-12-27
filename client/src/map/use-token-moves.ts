import { useRef, useState } from 'react';
import type { Character, Grid } from '@dnd/shared';
import type Konva from 'konva';
import { useParty } from '../party/party-context.ts';
import type { Point } from './camera.ts';
import { snapToGrid } from './grid.ts';

type Positions = ReadonlyMap<string, Point>;

const noPositions: Positions = new Map();

const shift = (positions: Positions, dx: number, dy: number): Positions =>
  new Map(
    [...positions].map(([id, { x, y }]) => [id, { x: x + dx, y: y + dy }]),
  );

const toPlaces = (positions: Positions) =>
  [...positions].map(([id, { x, y }]) => ({ id, x, y }));

export function useTokenMoves(
  sheetId: string,
  tokens: Character[],
  grid: Grid,
) {
  const { lives, selectedIds, act, sendLive, select } = useParty();
  const [moved, setMoved] = useState<Positions>(noPositions);
  const starts = useRef<Positions>(noPositions);

  const othersMoves = new Map(
    Object.values(lives)
      .filter((live) => live.sheetId === sheetId)
      .flatMap(({ drag }) => drag.map(({ id, x, y }) => [id, { x, y }])),
  );

  const getPosition = ({ id, place }: Character): Point =>
    moved.get(id) ??
    othersMoves.get(id) ?? { x: place?.x ?? 0, y: place?.y ?? 0 };

  const getMovable = (ids: ReadonlySet<string>): Positions =>
    new Map(
      tokens
        .filter(({ id, locked }) => ids.has(id) && !locked)
        .map((token) => [token.id, getPosition(token)]),
    );

  const save = (positions: Positions) => {
    if (positions.size === 0) return;
    setMoved(positions);
    act({ type: 'character.place', sheetId, places: toPlaces(positions) }, () =>
      setMoved((current) => (current === positions ? noPositions : current)),
    );
  };

  const getDelta = (id: string, { x, y }: Point) => {
    const start = starts.current.get(id);
    return start ? { x: x - start.x, y: y - start.y } : { x: 0, y: 0 };
  };

  return {
    getPosition,

    startDrag(id: string) {
      const isSelected = selectedIds.has(id);
      if (!isSelected) select([id]);
      starts.current = getMovable(isSelected ? selectedIds : new Set([id]));
    },

    drag(id: string, event: Konva.KonvaEventObject<DragEvent>) {
      const delta = getDelta(id, event.target.position());
      const positions = shift(starts.current, delta.x, delta.y);
      setMoved(positions);
      sendLive({ drag: toPlaces(positions) });
    },

    endDrag(
      { id, sizeFeet }: Character,
      event: Konva.KonvaEventObject<DragEvent>,
    ) {
      const position = event.target.position();
      const snap = grid.snap !== event.evt.altKey;
      const target = snap ? snapToGrid(position, sizeFeet, grid) : position;
      const delta = getDelta(id, target);
      save(shift(starts.current, delta.x, delta.y));
      sendLive({ drag: [] });
    },

    step(dx: number, dy: number) {
      save(
        shift(getMovable(selectedIds), dx * grid.cellFeet, dy * grid.cellFeet),
      );
    },
  };
}
