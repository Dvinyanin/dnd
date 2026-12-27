import { widthFeetLimits, type Grid } from '@dnd/shared';

export type CellSelection = {
  left: number;
  top: number;
  side: number;
};

const round = (value: number) => Math.round(value * 1000) / 1000;

const positiveRemainder = (value: number, divisor: number) =>
  ((value % divisor) + divisor) % divisor;

export function getGridLines(
  offset: number,
  cell: number,
  from: number,
  to: number,
): number[] {
  const first = Math.ceil((from - offset) / cell);
  const last = Math.floor((to - offset) / cell);
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, index) => offset + (first + index) * cell,
  );
}

export function calibrate(
  { left, top, side }: CellSelection,
  cellCount: number,
  cellFeet: number,
): { widthFeet: number; grid: Pick<Grid, 'offsetX' | 'offsetY'> } {
  const widthFeet = Math.min(
    widthFeetLimits.max,
    Math.max(widthFeetLimits.min, round((cellCount * cellFeet) / side)),
  );
  return {
    widthFeet,
    grid: {
      offsetX: round(positiveRemainder(left * widthFeet, cellFeet)),
      offsetY: round(positiveRemainder(top * widthFeet, cellFeet)),
    },
  };
}
