import { useRef, useState } from 'react';
import {
  snapToGrid,
  type Character,
  type Drawing,
  type Grid,
} from '@dnd/shared';
import type Konva from 'konva';
import { useParty } from '../party/party-context.ts';
import type { Point } from './camera.ts';
import { withGroups } from './groups.ts';

type Positions = ReadonlyMap<string, Point>;

const noPositions: Positions = new Map();

const maxLiveObjects = 200;

const shift = (positions: Positions, dx: number, dy: number): Positions =>
  new Map(
    [...positions].map(([id, { x, y }]) => [id, { x: x + dx, y: y + dy }]),
  );

const toPlaces = (positions: Positions) =>
  [...positions].map(([id, { x, y }]) => ({ id, x, y }));

export function useObjectMoves(
  sheetId: string,
  tokens: Character[],
  drawings: Drawing[],
  grid: Grid,
) {
  const { lives, selectedIds, isMaster, canControl, act, sendLive, select } =
    useParty();
  const [moved, setMoved] = useState<Positions>(noPositions);
  const starts = useRef<Positions>(noPositions);
  const objects = [...tokens, ...drawings];

  const othersMoves = new Map(
    Object.values(lives)
      .filter((live) => live.sheetId === sheetId)
      .flatMap(({ drag }) => drag.map(({ id, x, y }) => [id, { x, y }])),
  );

  const getPosition = (object: Character | Drawing): Point => {
    const { x, y } =
      'place' in object ? (object.place ?? { x: 0, y: 0 }) : object;
    return moved.get(object.id) ?? othersMoves.get(object.id) ?? { x, y };
  };

  const canMove = (object: Character | Drawing) =>
    'place' in object ? canControl(object) && !object.locked : isMaster;

  const getMovable = (ids: ReadonlySet<string>): Positions =>
    new Map(
      objects
        .filter((object) => ids.has(object.id) && canMove(object))
        .map((object) => [object.id, getPosition(object)]),
    );

  const save = (positions: Positions) => {
    if (positions.size === 0) return;
    setMoved(positions);
    const tokenIds = new Set(tokens.map(({ id }) => id));
    const all = toPlaces(positions);
    const places = all.filter(({ id }) => tokenIds.has(id));
    const changes = all.filter(({ id }) => !tokenIds.has(id));
    const settle = () =>
      setMoved((current) => (current === positions ? noPositions : current));
    if (places.length > 0) {
      act(
        { type: 'character.place', sheetId, places },
        changes.length > 0 ? undefined : settle,
      );
    }
    if (changes.length > 0) {
      act({ type: 'drawing.transform', sheetId, changes }, settle);
    }
  };

  const getDelta = (id: string, { x, y }: Point) => {
    const start = starts.current.get(id);
    return start ? { x: x - start.x, y: y - start.y } : { x: 0, y: 0 };
  };

  const snapDelta = (id: string, delta: Point): Point => {
    const moving = tokens.filter((token) => starts.current.has(token.id));
    const token = moving.find((item) => item.id === id) ?? moving[0];
    const start = token && starts.current.get(token.id);
    if (!start) return delta;
    const target = { x: start.x + delta.x, y: start.y + delta.y };
    const snapped = snapToGrid(target, token.sizeFeet, grid);
    return { x: snapped.x - start.x, y: snapped.y - start.y };
  };

  return {
    getPosition,
    canMove,

    startDrag(id: string) {
      const ids = withGroups(selectedIds.has(id) ? selectedIds : [id], objects);
      select(ids);
      starts.current = getMovable(ids);
    },

    drag(id: string, event: Konva.KonvaEventObject<DragEvent>) {
      const delta = getDelta(id, event.target.position());
      const positions = shift(starts.current, delta.x, delta.y);
      setMoved(positions);
      sendLive({ drag: toPlaces(positions).slice(0, maxLiveObjects) });
    },

    endDrag(id: string, event: Konva.KonvaEventObject<DragEvent>) {
      const free = getDelta(id, event.target.position());
      const snap = grid.snap !== event.evt.altKey;
      const delta = snap ? snapDelta(id, free) : free;
      save(shift(starts.current, delta.x, delta.y));
      sendLive({ drag: [] });
    },

    step(dx: number, dy: number) {
      const ids = withGroups(selectedIds, objects);
      save(shift(getMovable(ids), dx * grid.cellFeet, dy * grid.cellFeet));
    },
  };
}
