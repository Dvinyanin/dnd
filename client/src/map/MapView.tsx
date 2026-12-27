import {
  useEffect,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
} from 'react';
import {
  heightFeet,
  type Drawing,
  type SheetMap,
  type TreeNode,
} from '@dnd/shared';
import type Konva from 'konva';
import { Image, Layer, Rect, Shape, Stage } from 'react-konva';
import { fromTemplate, getStats } from '../characters/character-tools.ts';
import { getDragSource, hasDragSource } from '../characters/drag-data.ts';
import { createId } from '../create-id.ts';
import { useParty } from '../party/party-context.ts';
import {
  fitCamera,
  getArea,
  showArea,
  zoomAt,
  type Camera,
  type Point,
} from './camera.ts';
import { DrawingShape } from './DrawingShape.tsx';
import { getGridLines, snapToGrid, type CellSelection } from './grid.ts';
import { MapToolbar } from './MapToolbar.tsx';
import styles from './MapView.module.css';
import { Measure } from './Measure.tsx';
import { getAngle, getDistance, toLinePoints } from './shapes.ts';
import { getLabelFeet, Token } from './Token.tsx';
import type { Tool } from './tools.ts';
import { useImage } from './use-image.ts';
import { useSize } from './use-size.ts';
import { useTokenMoves } from './use-token-moves.ts';

type MapViewProps = {
  sheet: TreeNode;
  map: SheetMap;
  selectingCells: boolean;
  onSelectCells: (selection: CellSelection) => void;
};

type Gesture = {
  tool: Exclude<Tool, 'pointer'> | 'cells' | 'marquee';
  points: Point[];
  start: Point;
  end: Point;
};

type PointerEventHandler = (
  event: Konva.KonvaEventObject<PointerEvent>,
) => void;

const wheelSpeed = 0.0015;
const minCellPixels = 4;
const minGesturePixels = 6;
const minStatsPixels = 48;

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const isSameCamera = (a: Camera, b: Camera | null) =>
  a.x === b?.x && a.y === b.y && a.zoom === b.zoom;

const formatFeet = (feet: number) => `${Math.round(feet)} фт`;

function toRect({ start, end }: Gesture, square: boolean) {
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const width = square ? Math.max(dx, dy) : dx;
  const height = square ? width : dy;
  return {
    x: end.x < start.x ? start.x - width : start.x,
    y: end.y < start.y ? start.y - height : start.y,
    width,
    height,
  };
}

function toDrawing(
  { tool, start, end, points }: Gesture,
  color: string,
): Drawing | null {
  const base = { id: createId(), color, ...start };
  switch (tool) {
    case 'circle':
      return { ...base, kind: 'circle', radius: getDistance(start, end) };
    case 'cone':
      return {
        ...base,
        kind: 'cone',
        length: getDistance(start, end),
        angle: getAngle(start, end),
      };
    case 'line':
      return { ...base, kind: 'line', points: toLinePoints(start, points) };
    default:
      return null;
  }
}

export function MapView({
  sheet,
  map,
  selectingCells,
  onSelectCells,
}: MapViewProps) {
  const party = useParty();
  const { state, users, lives, selectedIds, followedLive, act, sendLive } =
    party;
  const { ref, size } = useSize<HTMLDivElement>();
  const { image, failed } = useImage(`/api/images/${map.image.id}`);
  const [movedCamera, setMovedCamera] = useState<Camera | null>(null);
  const [tool, setTool] = useState<Tool>('pointer');
  const [color, setColor] = useState('#ffd35c');
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(
    null,
  );

  const { grid, widthFeet } = map;
  const { drawings = [] } = sheet;
  const tokens = state.characters.filter(
    ({ place }) => place?.sheetId === sheet.id,
  );
  const moves = useTokenMoves(sheet.id, tokens, grid);
  const selectedDrawing = drawings.find(({ id }) => id === selectedDrawingId);

  if (size && followedLive?.area && followedLive.sheetId === sheet.id) {
    const followedCamera = showArea(followedLive.area, size, widthFeet);
    if (!isSameCamera(followedCamera, movedCamera)) {
      setMovedCamera(followedCamera);
    }
  }

  const camera = movedCamera ?? (size && fitCamera(size, map.image));
  const pixelsPerFoot = camera ? camera.zoom / widthFeet : 1;
  const area = camera && size && getArea(camera, size, widthFeet);
  const areaKey = area && JSON.stringify(area);

  useEffect(() => {
    if (areaKey) sendLive({ area: JSON.parse(areaKey) });
  }, [areaKey, sendLive]);

  useEffect(
    () => () => sendLive({ area: null, drag: [], ruler: null }),
    [sendLive],
  );

  const moveCamera = (next: Camera | null) => {
    party.stopFollowing();
    setMovedCamera(next);
  };

  const toFeet = (x: number, y: number): Point => ({
    x: (x - (camera?.x ?? 0)) / pixelsPerFoot,
    y: (y - (camera?.y ?? 0)) / pixelsPerFoot,
  });

  const getPointer = (event: Konva.KonvaEventObject<Event>): Point | null => {
    const pointer = event.target.getStage()?.getPointerPosition();
    return pointer ? toFeet(pointer.x, pointer.y) : null;
  };

  const selectDrawing = (id: string | null) => {
    setSelectedDrawingId(id);
    if (id) party.select([]);
  };

  const deleteSelected = () => {
    if (selectedDrawing) {
      const { id } = selectedDrawing;
      act({ type: 'drawing.delete', sheetId: sheet.id, id });
      return setSelectedDrawingId(null);
    }
    const ids = tokens
      .filter(({ id, locked }) => selectedIds.has(id) && !locked)
      .map(({ id }) => id);
    if (ids.length > 0) act({ type: 'character.unplace', ids });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const arrow = arrows[event.key];
    if (arrow) {
      event.preventDefault();
      moves.step(...arrow);
    }
    if (event.key === 'Delete') deleteSelected();
    if (event.key === 'Escape') {
      setTool('pointer');
      setGesture(null);
      sendLive({ ruler: null });
      selectDrawing(null);
      party.select([]);
    }
  };

  const handleWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const pointer = event.target.getStage()?.getPointerPosition();
    if (!pointer || !camera) return;
    const lines = event.evt.deltaMode === 1 ? 33 : 1;
    const factor = Math.exp(-event.evt.deltaY * lines * wheelSpeed);
    moveCamera(zoomAt(camera, pointer, factor));
  };

  const handleStageDragStart = (event: Konva.KonvaEventObject<DragEvent>) => {
    if (event.target === event.target.getStage() && gesture) {
      event.target.stopDrag();
    }
  };

  const handleStageDrag = (event: Konva.KonvaEventObject<DragEvent>) => {
    if (!camera || gesture || event.target !== event.target.getStage()) return;
    const { x, y } = event.target.position();
    moveCamera({ ...camera, x, y });
  };

  const handlePointerDown: PointerEventHandler = (event) => {
    ref.current?.focus({ preventScroll: true });
    if (event.evt.button !== 0) return;
    const onEmptySpace = event.target === event.target.getStage();
    const marquee = tool === 'pointer' && event.evt.shiftKey && onEmptySpace;
    if (!selectingCells && tool === 'pointer' && !marquee) return;
    const point = getPointer(event);
    if (!point) return;
    if (event.evt.target instanceof Element) {
      event.evt.target.setPointerCapture(event.evt.pointerId);
    }
    setGesture({
      tool: selectingCells ? 'cells' : tool === 'pointer' ? 'marquee' : tool,
      points: [point],
      start: point,
      end: point,
    });
  };

  const handlePointerMove: PointerEventHandler = (event) => {
    if (!gesture) return;
    const end = getPointer(event);
    if (!end) return;
    setGesture({
      ...gesture,
      end,
      points: gesture.tool === 'line' ? [...gesture.points, end] : [],
    });
    if (gesture.tool === 'ruler') {
      sendLive({ ruler: { from: gesture.start, to: end } });
    }
  };

  const addText = (position: Point) => {
    const text = prompt('Текст надписи')?.trim().slice(0, 200);
    if (!text) return;
    const drawing = { id: createId(), kind: 'text' as const, color, text };
    act({
      type: 'drawing.add',
      sheetId: sheet.id,
      drawing: { ...drawing, ...position },
    });
  };

  const handlePointerUp = () => {
    if (!gesture) return;
    setGesture(null);
    if (gesture.tool === 'ruler') return sendLive({ ruler: null });
    if (gesture.tool === 'text') return addText(gesture.start);

    const rect = toRect(gesture, gesture.tool === 'cells');
    const pixels = Math.max(rect.width, rect.height) * pixelsPerFoot;
    if (pixels < minGesturePixels) return;

    if (gesture.tool === 'cells') {
      return onSelectCells({
        left: rect.x / widthFeet,
        top: rect.y / widthFeet,
        side: rect.width / widthFeet,
      });
    }
    if (gesture.tool === 'marquee') {
      const inside = tokens.filter((token) => {
        const { x, y } = moves.getPosition(token);
        return (
          x >= rect.x &&
          y >= rect.y &&
          x <= rect.x + rect.width &&
          y <= rect.y + rect.height
        );
      });
      setSelectedDrawingId(null);
      return party.select(inside.map(({ id }) => id));
    }
    const drawing = toDrawing(gesture, color);
    if (drawing) act({ type: 'drawing.add', sheetId: sheet.id, drawing });
  };

  const handleStageClick = (event: Konva.KonvaEventObject<Event>) => {
    if (tool !== 'pointer' || event.target !== event.target.getStage()) return;
    selectDrawing(null);
    party.select([]);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    const source = getDragSource(event);
    if (!source) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const point = toFeet(event.clientX - box.left, event.clientY - box.top);
    const getPlace = (sizeFeet: number) =>
      grid.snap !== event.altKey ? snapToGrid(point, sizeFeet, grid) : point;

    if (source.kind === 'character') {
      const character = state.characters.find(({ id }) => id === source.id);
      if (!character) return;
      const { id, sizeFeet } = character;
      act({
        type: 'character.place',
        sheetId: sheet.id,
        places: [{ id, ...getPlace(sizeFeet) }],
      });
      return party.select([id]);
    }
    const template = state.templates.find(({ id }) => id === source.id);
    if (!template) return;
    const names = state.characters.map(({ name }) => name);
    const character = {
      ...fromTemplate(template, names),
      place: { sheetId: sheet.id, ...getPlace(template.sizeFeet) },
    };
    act({ type: 'character.create', character });
    party.select([character.id]);
  };

  const drawGrid = (context: Konva.Context) => {
    if (!area) return;
    const left = Math.max(0, area.x);
    const top = Math.max(0, area.y);
    const right = Math.min(widthFeet, area.x + area.width);
    const bottom = Math.min(heightFeet(map), area.y + area.height);
    if (right <= left || bottom <= top) return;

    context.beginPath();
    for (const x of getGridLines(grid.offsetX, grid.cellFeet, left, right)) {
      context.moveTo(x, top);
      context.lineTo(x, bottom);
    }
    for (const y of getGridLines(grid.offsetY, grid.cellFeet, top, bottom)) {
      context.moveTo(left, y);
      context.lineTo(right, y);
    }
    context.setAttr('strokeStyle', grid.color);
    context.setAttr('lineWidth', grid.thickness / pixelsPerFoot);
    context.stroke();
  };

  const renderGesture = () => {
    if (!gesture) return null;
    const { start, end } = gesture;
    if (gesture.tool === 'cells' || gesture.tool === 'marquee') {
      return (
        <Rect
          {...toRect(gesture, gesture.tool === 'cells')}
          fill="rgba(224, 168, 76, 0.25)"
          stroke="#e0a84c"
          strokeWidth={2}
          strokeScaleEnabled={false}
        />
      );
    }
    const distance = getDistance(start, end);
    const drawing =
      distance > 0 && (gesture.tool !== 'line' || gesture.points.length > 1)
        ? toDrawing(gesture, color)
        : null;
    return (
      <>
        {drawing && (
          <DrawingShape drawing={drawing} textFeet={grid.cellFeet * 0.6} />
        )}
        {gesture.tool !== 'line' && gesture.tool !== 'text' && (
          <Measure
            from={start}
            to={end}
            text={formatFeet(distance)}
            pixelsPerFoot={pixelsPerFoot}
            withLine={gesture.tool === 'ruler'}
          />
        )}
      </>
    );
  };

  const usingPointer = tool === 'pointer' && !selectingCells;

  const renderStage = () => {
    if (!size || !camera) return null;
    return (
      <Stage
        width={size.width}
        height={size.height}
        x={camera.x}
        y={camera.y}
        scaleX={pixelsPerFoot}
        scaleY={pixelsPerFoot}
        draggable={usingPointer}
        onDragStart={handleStageDragStart}
        onDragMove={handleStageDrag}
        onDragEnd={handleStageDrag}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={handleStageClick}
        onTap={handleStageClick}
      >
        <Layer listening={false}>
          {image && (
            <Image image={image} width={widthFeet} height={heightFeet(map)} />
          )}
          {grid.visible && grid.cellFeet * pixelsPerFoot >= minCellPixels && (
            <Shape opacity={grid.opacity} sceneFunc={drawGrid} />
          )}
        </Layer>
        <Layer listening={usingPointer}>
          {drawings.map((drawing) => (
            <DrawingShape
              key={drawing.id}
              drawing={drawing}
              textFeet={grid.cellFeet * 0.6}
              selected={drawing.id === selectedDrawingId}
              draggable={usingPointer}
              onSelect={() => selectDrawing(drawing.id)}
              onMove={({ x, y }) =>
                act({
                  type: 'drawing.move',
                  sheetId: sheet.id,
                  id: drawing.id,
                  x,
                  y,
                })
              }
            />
          ))}
          {tokens.map((token) => (
            <Token
              key={token.id}
              character={token}
              position={moves.getPosition(token)}
              selected={selectedIds.has(token.id)}
              current={state.combat?.currentId === token.id}
              stats={
                getLabelFeet(token.sizeFeet) * pixelsPerFoot >= minStatsPixels
                  ? getStats(token, state.combat)
                  : ''
              }
              draggable={usingPointer && !token.locked}
              onSelect={(add) => {
                setSelectedDrawingId(null);
                if (add) party.toggleSelected(token.id);
                else party.select([token.id]);
              }}
              onDragStart={() => {
                setSelectedDrawingId(null);
                moves.startDrag(token.id);
              }}
              onDragMove={(event) => moves.drag(token.id, event)}
              onDragEnd={(event) => moves.endDrag(token, event)}
            />
          ))}
        </Layer>
        <Layer listening={false}>
          {users.map(({ id, name }) => {
            const live = lives[id];
            if (!live?.ruler || live.sheetId !== sheet.id) return null;
            const { from, to } = live.ruler;
            return (
              <Measure
                key={id}
                from={from}
                to={to}
                text={`${name}: ${formatFeet(getDistance(from, to))}`}
                pixelsPerFoot={pixelsPerFoot}
                withLine
              />
            );
          })}
          {renderGesture()}
        </Layer>
      </Stage>
    );
  };

  return (
    <div
      ref={ref}
      className={styles.view}
      role="application"
      aria-label="Карта"
      tabIndex={0}
      data-drawing={!usingPointer || undefined}
      onKeyDown={handleKeyDown}
      onDragOver={(event) => {
        if (hasDragSource(event)) event.preventDefault();
      }}
      onDrop={handleDrop}
    >
      {renderStage()}
      {!image && (
        <p className={styles.message}>
          {failed ? 'Не удалось загрузить картинку.' : 'Загрузка карты…'}
        </p>
      )}
      <MapToolbar
        tool={tool}
        color={color}
        canDelete={selectedDrawing !== undefined}
        hasDrawings={drawings.length > 0}
        onToolChange={setTool}
        onColorChange={setColor}
        onDelete={deleteSelected}
        onClear={() => {
          if (confirm('Стереть все рисунки и надписи на листе?')) {
            act({ type: 'drawing.clear', sheetId: sheet.id });
          }
        }}
      />
      <button className={styles.fit} onClick={() => moveCamera(null)}>
        Показать всю карту
      </button>
    </div>
  );
}
