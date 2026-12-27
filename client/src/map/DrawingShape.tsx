import { getTextFeet, type Drawing } from '@dnd/shared';
import type Konva from 'konva';
import { Circle, Group, Line, Text } from 'react-konva';
import type { Point } from './camera.ts';
import { getConePoints } from './shapes.ts';
import type { MenuHandler } from './Token.tsx';

type DragHandler = (event: Konva.KonvaEventObject<DragEvent>) => void;

type DrawingShapeProps = {
  drawing: Drawing;
  cellFeet: number;
  position?: Point;
  selected?: boolean;
  draggable?: boolean;
  onSelect?: (add: boolean) => void;
  onMenu?: MenuHandler;
  onDragStart?: DragHandler;
  onDragMove?: DragHandler;
  onDragEnd?: DragHandler;
};

const textDesignSize = 32;

export function DrawingShape({
  drawing,
  cellFeet,
  position = drawing,
  selected = false,
  draggable = false,
  onSelect,
  onMenu,
  onDragStart,
  onDragMove,
  onDragEnd,
}: DrawingShapeProps) {
  const { color } = drawing;
  const stroke = {
    stroke: selected ? '#ffffff' : color,
    strokeWidth: selected ? 4 : 3,
    strokeScaleEnabled: false,
    hitStrokeWidth: 14,
  };

  const handleClick = (event: Konva.KonvaEventObject<MouseEvent>) => {
    event.cancelBubble = true;
    if (event.evt.button !== 0) return;
    const { ctrlKey, metaKey, shiftKey } = event.evt;
    onSelect?.(ctrlKey || metaKey || shiftKey);
  };

  const renderShape = () => {
    switch (drawing.kind) {
      case 'circle':
        return (
          <Circle radius={drawing.radius} fill={`${color}40`} {...stroke} />
        );
      case 'cone':
        return (
          <Line
            closed
            points={getConePoints(drawing.length, drawing.angle)}
            fill={`${color}40`}
            {...stroke}
          />
        );
      case 'line':
        return (
          <Line
            points={drawing.points}
            lineCap="round"
            lineJoin="round"
            {...stroke}
          />
        );
      case 'text': {
        const scale = getTextFeet(drawing, cellFeet) / textDesignSize;
        return (
          <Text
            text={drawing.text}
            scaleX={scale}
            scaleY={scale}
            fontFamily="system-ui, sans-serif"
            fontStyle="bold"
            fontSize={textDesignSize}
            fill={color}
            stroke={selected ? '#ffffff' : '#14171c'}
            strokeWidth={6}
            fillAfterStrokeEnabled
          />
        );
      }
    }
  };

  return (
    <Group
      x={position.x}
      y={position.y}
      draggable={draggable}
      onClick={handleClick}
      onTap={(event) => {
        event.cancelBubble = true;
        onSelect?.(false);
      }}
      onContextMenu={onMenu}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
    >
      {renderShape()}
    </Group>
  );
}
