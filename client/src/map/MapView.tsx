import { useState } from 'react';
import { heightFeet, type SheetMap } from '@dnd/shared';
import type Konva from 'konva';
import { Image, Layer, Rect, Shape, Stage } from 'react-konva';
import { fitCamera, zoomAt, type Camera, type Point } from './camera.ts';
import { getGridLines, type CellSelection } from './grid.ts';
import styles from './MapView.module.css';
import { useImage } from './use-image.ts';
import { useSize } from './use-size.ts';

type MapViewProps = {
  map: SheetMap;
  selectingCells: boolean;
  onSelectCells: (selection: CellSelection) => void;
};

type Selection = {
  start: Point;
  end: Point;
};

const wheelSpeed = 0.0015;
const minCellPixels = 4;
const minSelectionPixels = 6;

function toSquare({ start, end }: Selection): CellSelection {
  const side = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
  return {
    left: end.x < start.x ? start.x - side : start.x,
    top: end.y < start.y ? start.y - side : start.y,
    side,
  };
}

export function MapView({ map, selectingCells, onSelectCells }: MapViewProps) {
  const { ref, size } = useSize<HTMLDivElement>();
  const { image, failed } = useImage(`/api/images/${map.image.id}`);
  const [movedCamera, setMovedCamera] = useState<Camera | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);

  const camera = movedCamera ?? (size && fitCamera(size, map.image));

  const getImagePoint = (stage: Konva.Stage | null): Point | null => {
    const pointer = stage?.getPointerPosition();
    if (!pointer || !camera) return null;
    return {
      x: (pointer.x - camera.x) / camera.zoom,
      y: (pointer.y - camera.y) / camera.zoom,
    };
  };

  const handleWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const pointer = event.target.getStage()?.getPointerPosition();
    if (!pointer || !camera) return;
    const lines = event.evt.deltaMode === 1 ? 33 : 1;
    const factor = Math.exp(-event.evt.deltaY * lines * wheelSpeed);
    setMovedCamera(zoomAt(camera, pointer, factor));
  };

  const handleDragMove = (event: Konva.KonvaEventObject<DragEvent>) => {
    if (!camera) return;
    const { x, y } = event.target.position();
    setMovedCamera({ ...camera, x, y });
  };

  const handlePointerDown = (event: Konva.KonvaEventObject<PointerEvent>) => {
    if (!selectingCells || event.evt.button !== 0) return;
    const point = getImagePoint(event.target.getStage());
    if (!point) return;
    (event.evt.target as Element).setPointerCapture(event.evt.pointerId);
    setSelection({ start: point, end: point });
  };

  const handlePointerMove = (event: Konva.KonvaEventObject<PointerEvent>) => {
    if (!selection) return;
    const point = getImagePoint(event.target.getStage());
    if (point) setSelection({ ...selection, end: point });
  };

  const handlePointerUp = () => {
    if (!selection || !camera) return;
    setSelection(null);
    const square = toSquare(selection);
    if (square.side * camera.zoom >= minSelectionPixels) onSelectCells(square);
  };

  const renderStage = () => {
    if (!size || !camera) return null;
    const { grid, widthFeet } = map;
    const height = heightFeet(map);
    const pixelsPerFoot = camera.zoom / widthFeet;
    const square = selection && toSquare(selection);

    const drawGrid = (context: Konva.Context) => {
      const left = Math.max(0, -camera.x / pixelsPerFoot);
      const top = Math.max(0, -camera.y / pixelsPerFoot);
      const right = Math.min(
        widthFeet,
        (size.width - camera.x) / pixelsPerFoot,
      );
      const bottom = Math.min(height, (size.height - camera.y) / pixelsPerFoot);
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

    return (
      <Stage
        width={size.width}
        height={size.height}
        x={camera.x}
        y={camera.y}
        scaleX={pixelsPerFoot}
        scaleY={pixelsPerFoot}
        draggable={!selectingCells}
        onDragMove={handleDragMove}
        onDragEnd={handleDragMove}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <Layer listening={false}>
          {image && <Image image={image} width={widthFeet} height={height} />}
          {grid.visible && grid.cellFeet * pixelsPerFoot >= minCellPixels && (
            <Shape opacity={grid.opacity} sceneFunc={drawGrid} />
          )}
          {square && (
            <Rect
              x={square.left * widthFeet}
              y={square.top * widthFeet}
              width={square.side * widthFeet}
              height={square.side * widthFeet}
              fill="rgba(224, 168, 76, 0.25)"
              stroke="#e0a84c"
              strokeWidth={2}
              strokeScaleEnabled={false}
            />
          )}
        </Layer>
      </Stage>
    );
  };

  return (
    <div
      ref={ref}
      className={styles.view}
      data-selecting={selectingCells || undefined}
    >
      {renderStage()}
      {!image && (
        <p className={styles.message}>
          {failed ? 'Не удалось загрузить картинку.' : 'Загрузка карты…'}
        </p>
      )}
      <button className={styles.fit} onClick={() => setMovedCamera(null)}>
        Показать всю карту
      </button>
    </div>
  );
}
