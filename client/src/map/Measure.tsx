import { Group, Label, Line, Tag, Text } from 'react-konva';
import type { Point } from './camera.ts';

type MeasureProps = {
  from: Point;
  to: Point;
  text: string;
  pixelsPerFoot: number;
  withLine?: boolean;
};

export function Measure({
  from,
  to,
  text,
  pixelsPerFoot,
  withLine = false,
}: MeasureProps) {
  return (
    <Group listening={false}>
      {withLine && (
        <Line
          points={[from.x, from.y, to.x, to.y]}
          stroke="#ffd35c"
          strokeWidth={3}
          strokeScaleEnabled={false}
          dash={[10, 6]}
        />
      )}
      <Label
        x={to.x}
        y={to.y}
        scaleX={1 / pixelsPerFoot}
        scaleY={1 / pixelsPerFoot}
        offsetX={-14}
        offsetY={-10}
      >
        <Tag fill="#14171c" opacity={0.85} cornerRadius={5} />
        <Text
          text={text}
          padding={6}
          fontFamily="system-ui, sans-serif"
          fontSize={15}
          fill="#ffffff"
        />
      </Label>
    </Group>
  );
}
