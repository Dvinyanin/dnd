import {
  getAreaBox,
  type MapPlan,
  type PlanArea,
  type PlanDoor,
  type Surface,
} from '@dnd/shared';
import type Konva from 'konva';
import { Circle, Group, Line, Rect, Text } from 'react-konva';
import type { Point } from './camera.ts';
import { measureText } from './measure-text.ts';

const surfaceColors: Record<Surface, string> = {
  rock: '#4a4641',
  stone: '#c9c1b1',
  wood: '#b98a5a',
  earth: '#a08560',
  grass: '#8aa866',
  sand: '#dfca94',
  snow: '#e9eef2',
  water: '#6fa3c4',
  lava: '#d9622b',
  pit: '#17150f',
};

const wallColor = '#26221d';

const doorColors: Record<Exclude<PlanDoor['kind'], 'opening'>, string> = {
  door: '#f0a030',
  locked: '#b03a2e',
  secret: '#8d6bb8',
  window: '#9fd3ee',
};

const wallFeet = 0.8;
const nameDesignSize = 32;

const toLine = (points: Point[]) => points.flatMap(({ x, y }) => [x, y]);

function AreaShape({ area, ...style }: { area: PlanArea } & Konva.ShapeConfig) {
  switch (area.shape) {
    case 'rect':
      return <Rect {...getAreaBox(area)} {...style} />;
    case 'circle':
      return <Circle x={area.x} y={area.y} radius={area.radius} {...style} />;
    case 'polygon':
      return <Line closed points={toLine(area.points)} {...style} />;
  }
}

type PlanFloorProps = {
  plan: MapPlan;
  widthFeet: number;
};

export function PlanFloor({ plan, widthFeet }: PlanFloorProps) {
  const size = { width: widthFeet, height: plan.heightFeet };
  return (
    <Group clip={{ x: 0, y: 0, ...size }}>
      <Rect {...size} fill={surfaceColors[plan.background]} />
      {plan.areas.map((area, index) => (
        <AreaShape key={index} area={area} fill={surfaceColors[area.surface]} />
      ))}
    </Group>
  );
}

function AreaName({ area, cellFeet }: { area: PlanArea; cellFeet: number }) {
  if (!area.name) return null;
  const box = getAreaBox(area);
  const widthPerFoot = measureText(area.name);
  const feet = Math.min(cellFeet * 0.45, (box.width * 0.9) / widthPerFoot);
  const scale = feet / nameDesignSize;
  return (
    <Text
      text={area.name}
      x={box.x + (box.width - widthPerFoot * feet) / 2}
      y={box.y + (box.height - feet) / 2}
      scaleX={scale}
      scaleY={scale}
      fontFamily="system-ui, sans-serif"
      fontStyle="bold"
      fontSize={nameDesignSize}
      fill="#26221d"
      stroke="#f4efe4"
      strokeWidth={5}
      fillAfterStrokeEnabled
      opacity={0.75}
    />
  );
}

type PlanWallsProps = {
  plan: MapPlan;
  cellFeet: number;
};

export function PlanWalls({ plan, cellFeet }: PlanWallsProps) {
  const wall = { stroke: wallColor, strokeWidth: wallFeet };
  return (
    <>
      {plan.areas.map(
        (area, index) =>
          area.walls && <AreaShape key={index} area={area} {...wall} />,
      )}
      {plan.walls.map((points, index) => (
        <Line key={index} points={toLine(points)} lineCap="square" {...wall} />
      ))}
      {plan.doors.map(({ kind, from, to }, index) => (
        <Group key={index}>
          {kind !== 'secret' && (
            <Line
              points={toLine([from, to])}
              stroke="#000000"
              strokeWidth={wallFeet * 1.5}
              globalCompositeOperation="destination-out"
            />
          )}
          {kind !== 'opening' && (
            <Line
              points={toLine([from, to])}
              stroke={doorColors[kind]}
              strokeWidth={wallFeet * (kind === 'window' ? 0.4 : 1)}
            />
          )}
        </Group>
      ))}
      {plan.areas.map((area, index) => (
        <AreaName key={index} area={area} cellFeet={cellFeet} />
      ))}
    </>
  );
}
