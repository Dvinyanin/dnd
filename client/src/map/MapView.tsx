import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
} from 'react';
import {
  createFromMonster,
  heightFeet,
  sizes,
  snapToGrid,
  transformDrawing,
  type Character,
  type Drawing,
  type SheetMap,
  type TreeNode,
} from '@dnd/shared';
import type Konva from 'konva';
import { Circle, Image, Layer, Rect, Shape, Stage } from 'react-konva';
import { loadBestiary } from '../bestiary/load-bestiary.ts';
import { fromTemplate, getStats } from '../characters/character-tools.ts';
import { getDragSource, hasDragSource } from '../characters/drag-data.ts';
import { createId } from '../create-id.ts';
import { isCursorHidden } from '../party/cursor-settings.ts';
import { useParty } from '../party/party-context.ts';
import {
  centerOn,
  fitCamera,
  getArea,
  showArea,
  zoomAt,
  type Camera,
  type Point,
} from './camera.ts';
import { CursorsLayer } from './CursorsLayer.tsx';
import { DrawingShape } from './DrawingShape.tsx';
import { getGridLines, type CellSelection } from './grid.ts';
import { withGroups } from './groups.ts';
import { MapToolbar } from './MapToolbar.tsx';
import styles from './MapView.module.css';
import { Measure } from './Measure.tsx';
import { measureText } from './measure-text.ts';
import { ObjectMenu, type MenuTarget } from './ObjectMenu.tsx';
import { PlanFloor, PlanWalls } from './PlanShape.tsx';
import {
  getAngle,
  getDistance,
  getDrawingBox,
  getHandle,
  getResize,
  toLinePoints,
} from './shapes.ts';
import { getLabelFeet, Token } from './Token.tsx';
import { ToolIcon } from './ToolIcon.tsx';
import type { Tool } from './tools.ts';
import { useImage } from './use-image.ts';
import { useObjectMoves } from './use-object-moves.ts';
import { useOwnCursor } from './use-own-cursor.ts';
import { useSmoothArea } from './use-smooth-area.ts';
import { useSize } from './use-size.ts';

type MapViewProps = {
  sheet: TreeNode;
  map: SheetMap;
  selectingCells: boolean;
  onSelectCells: (selection: CellSelection) => void;
};

type Gesture = {
  tool: Exclude<Tool, 'pointer'> | 'cells';
  points: Point[];
  start: Point;
  end: Point;
};

type Resizing = { id: string; point: Point; saving: boolean };

type PointerEventHandler = (
  event: Konva.KonvaEventObject<PointerEvent>,
) => void;

const wheelSpeed = 0.0015;
const zoomStep = 1.35;
const minCellPixels = 4;
const minGesturePixels = 6;
const minStatsPixels = 48;

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const handleOffset = Math.SQRT1_2 / 2;

const getNearestSize = (feet: number) =>
  sizes.reduce(
    (best, { feet: size }) =>
      Math.abs(size - feet) < Math.abs(best - feet) ? size : best,
    5,
  );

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
  const {
    state,
    users,
    lives,
    isMaster,
    selectedIds,
    followedLive,
    focus,
    act,
    sendLive,
  } = party;
  const { ref, size } = useSize<HTMLDivElement>();
  const { image, failed } = useImage(
    map.image ? `/api/images/${map.image.id}` : null,
  );
  const [movedCamera, setMovedCamera] = useState<Camera | null>(null);
  const [handledFocus, setHandledFocus] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('pointer');
  const [color, setColor] = useState('#ffd35c');
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [resizing, setResizing] = useState<Resizing | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const pressedTool = useRef<Tool>('pointer');
  const closeMenu = useCallback(() => setMenu(null), []);

  const { grid, widthFeet } = map;
  const { drawings = [] } = sheet;
  const tokens = state.characters.filter(
    ({ place }) => place?.sheetId === sheet.id,
  );
  const objects = [...tokens, ...drawings];
  const moves = useObjectMoves(sheet.id, tokens, drawings, grid);
  const selectedTokens = tokens.filter(({ id }) => selectedIds.has(id));
  const selectedDrawings = drawings.filter(({ id }) => selectedIds.has(id));

  const followedArea = useSmoothArea(
    party.followedId,
    followedLive?.sheetId === sheet.id ? followedLive.area : null,
  );
  if (size && followedArea) {
    const followedCamera = showArea(followedArea, size, widthFeet);
    if (!isSameCamera(followedCamera, movedCamera)) {
      setMovedCamera(followedCamera);
    }
  }

  const camera =
    movedCamera ??
    (size && fitCamera(size, { width: widthFeet, height: heightFeet(map) }));
  if (
    camera &&
    size &&
    focus?.sheetId === sheet.id &&
    focus.key !== handledFocus
  ) {
    setHandledFocus(focus.key);
    setMovedCamera(centerOn(camera, focus, size, widthFeet));
  }
  const pixelsPerFoot = camera ? camera.zoom / widthFeet : 1;
  const ownCursor = useOwnCursor(sheet.id, camera, widthFeet, party.sendCursor);
  const area = camera && size && getArea(camera, size, widthFeet);
  const areaKey = area && JSON.stringify(area);

  useEffect(() => {
    if (!areaKey) return;
    sendLive({ area: { ...JSON.parse(areaKey), time: performance.now() } });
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

  const selectObject = (id: string, add: boolean) => {
    const group = withGroups([id], objects);
    if (!add) return party.select(group);
    const next = new Set(selectedIds);
    const remove = next.has(id);
    for (const member of group) {
      if (remove) next.delete(member);
      else next.add(member);
    }
    party.select(next);
  };

  const selectAll = () => party.select(objects.map(({ id }) => id));

  const eraseSelected = () => {
    const ids = selectedDrawings.map(({ id }) => id);
    if (ids.length > 0) {
      act({ type: 'drawing.delete', sheetId: sheet.id, ids });
    }
  };

  const deleteSelected = () => {
    if (!isMaster) return;
    eraseSelected();
    const ids = selectedTokens
      .filter(({ locked }) => !locked)
      .map(({ id }) => id);
    if (ids.length > 0) act({ type: 'character.unplace', ids });
  };

  const setGroup = (groupId: string | null) => {
    if (!isMaster) return;
    const ids = [...selectedTokens, ...selectedDrawings].map(({ id }) => id);
    if (ids.length === 0 || (groupId && ids.length === 1)) return;
    act({ type: 'group.set', sheetId: sheet.id, ids, groupId });
  };

  const openMenu = (
    event: Konva.KonvaEventObject<PointerEvent>,
    id: string | null,
  ) => {
    event.evt.preventDefault();
    event.cancelBubble = true;
    if (tool !== 'pointer' || selectingCells) return;
    if (id && !selectedIds.has(id)) selectObject(id, false);
    setMenu({ x: event.evt.clientX, y: event.evt.clientY, id });
  };

  const getDrawingResize = (drawing: Drawing, point: Point) =>
    getResize(
      drawing,
      getDrawingBox(drawing, grid.cellFeet, measureText),
      point,
      minGesturePixels / pixelsPerFoot,
    );

  const getTokenSize = (token: Character) => {
    if (resizing?.id !== token.id) return token.sizeFeet;
    const center = moves.getPosition(token);
    return getNearestSize(getDistance(center, resizing.point) * 2);
  };

  const getShownDrawing = (drawing: Drawing) => {
    const moved = { ...drawing, ...moves.getPosition(drawing) };
    return resizing?.id === drawing.id
      ? transformDrawing(
          moved,
          getDrawingResize(moved, resizing.point),
          grid.cellFeet,
        )
      : moved;
  };

  const finishResize = ({ id, point }: Resizing) => {
    const settle = () => setResizing(null);
    setResizing({ id, point, saving: true });
    const token = tokens.find((item) => item.id === id);
    const drawing = drawings.find((item) => item.id === id);
    if (token) {
      const changes = { sizeFeet: getTokenSize(token) };
      act({ type: 'character.update', ids: [id], changes }, settle);
    } else if (drawing) {
      const changes = [getDrawingResize(drawing, point)];
      act({ type: 'drawing.transform', sheetId: sheet.id, changes }, settle);
    } else {
      settle();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const arrow = arrows[event.key];
    if (arrow) {
      event.preventDefault();
      moves.step(...arrow);
    }
    if (event.ctrlKey || event.metaKey) {
      if (event.code === 'KeyG') setGroup(event.shiftKey ? null : createId());
      else if (event.code === 'KeyA') selectAll();
      else return;
      return event.preventDefault();
    }
    if (event.key === 'Delete') deleteSelected();
    if (event.key === 'Escape') {
      setTool('pointer');
      setGesture(null);
      setResizing(null);
      sendLive({ ruler: null });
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

  const zoomBy = (factor: number) => {
    if (!camera || !size) return;
    const center = { x: size.width / 2, y: size.height / 2 };
    moveCamera(zoomAt(camera, center, factor));
  };

  const handleStageDragStart = (event: Konva.KonvaEventObject<DragEvent>) => {
    if (event.target === event.target.getStage() && (gesture || resizing)) {
      event.target.stopDrag();
    }
  };

  const handleStageDrag = (event: Konva.KonvaEventObject<DragEvent>) => {
    if (!camera || gesture || resizing) return;
    if (event.target !== event.target.getStage()) return;
    const { x, y } = event.target.position();
    moveCamera({ ...camera, x, y });
  };

  const getCenter = (object: Character | Drawing): Point => {
    if ('place' in object) return moves.getPosition(object);
    const box = getDrawingBox(object, grid.cellFeet, measureText);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  const handlePointerDown: PointerEventHandler = (event) => {
    ref.current?.focus({ preventScroll: true });
    pressedTool.current = tool;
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

  const handleResizeStart = (
    event: Konva.KonvaEventObject<PointerEvent>,
    id: string,
  ) => {
    if (event.evt.button !== 0) return;
    event.cancelBubble = true;
    const point = getPointer(event);
    if (!point) return;
    if (event.evt.target instanceof Element) {
      event.evt.target.setPointerCapture(event.evt.pointerId);
    }
    setResizing({ id, point, saving: false });
  };

  const handlePointerMove: PointerEventHandler = (event) => {
    const end = getPointer(event);
    if (!end) return;
    if (resizing && !resizing.saving) {
      return setResizing({ ...resizing, point: end });
    }
    if (!gesture) return;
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
    if (resizing && !resizing.saving) return finishResize(resizing);
    if (!gesture) return;
    setGesture(null);
    if (gesture.tool === 'ruler') return sendLive({ ruler: null });
    if (gesture.tool === 'text') return addText(gesture.start);
    if (gesture.tool === 'marquee') setTool('pointer');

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
      const inside = objects.filter((object) => {
        const { x, y } = getCenter(object);
        return (
          x >= rect.x &&
          y >= rect.y &&
          x <= rect.x + rect.width &&
          y <= rect.y + rect.height
        );
      });
      const ids = inside.map(({ id }) => id);
      return party.select(withGroups(ids, objects));
    }
    const drawing = toDrawing(gesture, color);
    if (drawing) act({ type: 'drawing.add', sheetId: sheet.id, drawing });
  };

  const handleStageClick = (event: Konva.KonvaEventObject<Event>) => {
    if (pressedTool.current !== 'pointer') return;
    if (event.target !== event.target.getStage()) return;
    if (event.evt instanceof MouseEvent && event.evt.button !== 0) return;
    party.select([]);
  };

  const handleDrop = async (event: ReactDragEvent<HTMLDivElement>) => {
    const source = getDragSource(event);
    if (!source) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const point = toFeet(event.clientX - box.left, event.clientY - box.top);
    const snap = grid.snap !== event.altKey;
    const getPlace = (sizeFeet: number) =>
      snap ? snapToGrid(point, sizeFeet, grid) : point;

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
    const names = state.characters.map(({ name }) => name);
    const create = (character: Character) => {
      const place = { sheetId: sheet.id, ...getPlace(character.sizeFeet) };
      act({ type: 'character.create', character: { ...character, place } });
      party.select([character.id]);
    };

    if (source.kind === 'monster') {
      const monsters = await loadBestiary();
      const monster = monsters.find(({ id }) => id === source.id);
      if (monster) create(createFromMonster(createId(), monster, names));
      return;
    }
    const template = state.templates.find(({ id }) => id === source.id);
    if (template) create(fromTemplate(template, names));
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
        {drawing && <DrawingShape drawing={drawing} cellFeet={grid.cellFeet} />}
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

  const renderHandle = () => {
    const [object, ...others] = [...selectedTokens, ...selectedDrawings];
    if (!isMaster || !object || others.length > 0 || !usingPointer) {
      return null;
    }
    if ('locked' in object && object.locked) return null;
    let position: Point;
    if ('place' in object) {
      const { x, y } = moves.getPosition(object);
      const offset = getTokenSize(object) * handleOffset;
      position = { x: x + offset, y: y + offset };
    } else {
      const drawing = getShownDrawing(object);
      const box = getDrawingBox(drawing, grid.cellFeet, measureText);
      position = getHandle(drawing, box);
    }
    return (
      <Circle
        name="resize-handle"
        {...position}
        radius={6 / pixelsPerFoot}
        fill="#e0a84c"
        stroke="#14171c"
        strokeWidth={2 / pixelsPerFoot}
        hitStrokeWidth={14 / pixelsPerFoot}
        onPointerDown={(event) => handleResizeStart(event, object.id)}
        onClick={(event) => {
          event.cancelBubble = true;
        }}
        onTap={(event) => {
          event.cancelBubble = true;
        }}
        onContextMenu={(event) => openMenu(event, object.id)}
      />
    );
  };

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
        onContextMenu={(event) => openMenu(event, null)}
      >
        <Layer listening={false}>
          {map.plan && <PlanFloor plan={map.plan} widthFeet={widthFeet} />}
          {image && (
            <Image image={image} width={widthFeet} height={heightFeet(map)} />
          )}
          {grid.visible && grid.cellFeet * pixelsPerFoot >= minCellPixels && (
            <Shape opacity={grid.opacity} sceneFunc={drawGrid} />
          )}
        </Layer>
        {map.plan && (
          <Layer listening={false}>
            <PlanWalls plan={map.plan} cellFeet={grid.cellFeet} />
          </Layer>
        )}
        <Layer listening={usingPointer}>
          {drawings.map((drawing) => (
            <DrawingShape
              key={drawing.id}
              drawing={getShownDrawing(drawing)}
              cellFeet={grid.cellFeet}
              selected={selectedIds.has(drawing.id)}
              draggable={usingPointer && moves.canMove(drawing)}
              onSelect={(add) => selectObject(drawing.id, add)}
              onMenu={(event) => openMenu(event, drawing.id)}
              onDragStart={() => moves.startDrag(drawing.id)}
              onDragMove={(event) => moves.drag(drawing.id, event)}
              onDragEnd={(event) => moves.endDrag(drawing.id, event)}
            />
          ))}
          {tokens.map((token) => (
            <Token
              key={token.id}
              character={{ ...token, sizeFeet: getTokenSize(token) }}
              position={moves.getPosition(token)}
              selected={selectedIds.has(token.id)}
              current={state.combat?.currentId === token.id}
              stats={
                getLabelFeet(token.sizeFeet) * pixelsPerFoot >= minStatsPixels
                  ? getStats(token, state.combat)
                  : ''
              }
              draggable={usingPointer && moves.canMove(token)}
              onSelect={(add) => selectObject(token.id, add)}
              onOpen={() => party.showProperties(token.id)}
              onMenu={(event) => openMenu(event, token.id)}
              onDragStart={() => moves.startDrag(token.id)}
              onDragMove={(event) => moves.drag(token.id, event)}
              onDragEnd={(event) => moves.endDrag(token.id, event)}
            />
          ))}
          {renderHandle()}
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
        <CursorsLayer
          store={party.cursors}
          users={users.filter(
            ({ userId }) => !isCursorHidden(party.cursorSettings, userId),
          )}
          sheetId={sheet.id}
          pixelsPerFoot={pixelsPerFoot}
        />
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
      {...ownCursor}
      onDragOver={(event) => {
        if (hasDragSource(event)) event.preventDefault();
      }}
      onDrop={handleDrop}
    >
      {renderStage()}
      {map.image && !image && (
        <p className={styles.message}>
          {failed ? 'Не удалось загрузить картинку.' : 'Загрузка карты…'}
        </p>
      )}
      <MapToolbar
        tool={tool}
        canDraw={isMaster}
        color={color}
        canDelete={selectedDrawings.length > 0}
        hasDrawings={drawings.length > 0}
        onToolChange={setTool}
        onColorChange={setColor}
        onDelete={eraseSelected}
        onClear={() => {
          if (confirm('Стереть все рисунки и надписи на листе?')) {
            act({ type: 'drawing.clear', sheetId: sheet.id });
          }
        }}
      />
      {menu && (
        <ObjectMenu
          target={menu}
          tokens={selectedTokens}
          drawings={selectedDrawings}
          onGroup={() => setGroup(createId())}
          onUngroup={() => setGroup(null)}
          onErase={eraseSelected}
          onSelectAll={selectAll}
          onFit={() => moveCamera(null)}
          onClose={closeMenu}
        />
      )}
      <div className={styles.zoom} role="group" aria-label="Масштаб">
        <button
          title="Отдалить"
          aria-label="Отдалить"
          onClick={() => zoomBy(1 / zoomStep)}
        >
          <ToolIcon name="zoomOut" />
        </button>
        <button
          title="Приблизить"
          aria-label="Приблизить"
          onClick={() => zoomBy(zoomStep)}
        >
          <ToolIcon name="zoomIn" />
        </button>
        <button
          title="Показать всю карту"
          aria-label="Показать всю карту"
          onClick={() => moveCamera(null)}
        >
          <ToolIcon name="fit" />
        </button>
      </div>
    </div>
  );
}
