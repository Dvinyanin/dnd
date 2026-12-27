import type { Drawing } from '@dnd/shared';
import type Konva from 'konva';
import { Circle, Group, Line, Text } from 'react-konva';
import type { Point } from './camera.ts';
import { getConePoints } from './shapes.ts';

type DrawingShapeProps = {
  drawing: Drawing;
  textFeet: number;
  selected?: boolean;
  draggable?: boolean;
  onSelect?: () => void;
  onMove?: (position: Point) => void;
};

const textDesignSize = 32;

export function DrawingShape({
  drawing,
  textFeet,
  selected = false,
  draggable = false,
  onSelect,
  onMove,
}: DrawingShapeProps) {
  const { color, x, y } = drawing;
  const stroke = {
    stroke: selected ? '#ffffff' : color,
    strokeWidth: selected ? 4 : 3,
    strokeScaleEnabled: false,
    hitStrokeWidth: 14,
  };

  const handleSelect = (event: Konva.KonvaEventObject<Event>) => {
    event.cancelBubble = true;
    onSelect?.();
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
      case 'text':
        return (
          <Text
            text={drawing.text}
            scaleX={textFeet / textDesignSize}
            scaleY={textFeet / textDesignSize}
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
  };

  return (
    <Group
      x={x}
      y={y}
      draggable={draggable}
      onClick={handleSelect}
      onTap={handleSelect}
      onDragStart={() => onSelect?.()}
      onDragEnd={(event) => onMove?.(event.target.position())}
    >
      {renderShape()}
    </Group>
  );
}
