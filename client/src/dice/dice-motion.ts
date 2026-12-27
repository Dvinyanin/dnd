import type { DiceThrow, Die } from './dice-throw.ts';
import {
  apply,
  getRestingOrientation,
  getShape,
  multiply,
  rotation,
  scale,
  type Matrix,
  type Vector,
} from './dice-shapes.ts';

export type RollingDie = {
  die: Die;
  radius: number;
  x: number;
  y: number;
  distance: number;
  angle: number;
  spin: number;
  yaw: number;
  duration: number;
  hop: number;
};

export type DieFrame = {
  die: Die;
  radius: number;
  orientation: Matrix;
  position: Vector;
};

const between = (random: () => number, min: number, max: number) =>
  min + (max - min) * random();

export function planRoll(
  dice: DiceThrow['dice'],
  width: number,
  height: number,
  random: () => number,
): RollingDie[] {
  const hasCaptions = dice.some(({ caption }) => caption);
  const areaWidth = Math.min(width * 0.7, 900);
  const areaHeight = height * 0.6;
  const rowGap = hasCaptions ? 1.35 : 1;
  let columns = 1;
  let cell = 0;
  for (let count = 1; count <= dice.length; count += 1) {
    const rows = Math.ceil(dice.length / count);
    const fitting = Math.min(
      130,
      areaWidth / count,
      areaHeight / (rows * rowGap),
    );
    if (fitting >= cell) {
      cell = fitting;
      columns = count;
    }
  }
  const rows = Math.ceil(dice.length / columns);
  const radius = cell * 0.38;
  const direction = between(random, -0.5, 0.5) + (random() < 0.5 ? 0 : Math.PI);
  const jitter = hasCaptions ? 0 : cell * 0.08;

  return dice.map((die, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, dice.length - row * columns);
    const column = index % columns;
    return {
      die,
      radius,
      x: (column - (inRow - 1) / 2) * cell + between(random, -jitter, jitter),
      y:
        ((rows - 1) / 2 - row) * cell * rowGap +
        between(random, -jitter, jitter),
      distance: Math.max(width, height) * between(random, 0.6, 0.75),
      angle: direction + between(random, -0.08, 0.08),
      spin: between(random, -3, 3),
      yaw: between(random, -0.3, 0.3),
      duration: between(random, 1100, 1500),
      hop: radius * between(random, 1, 2.2),
    };
  });
}

export const getRollDuration = (dice: RollingDie[]) =>
  Math.max(0, ...dice.map(({ duration }) => duration));

export function getFrame(rolling: RollingDie, time: number): DieFrame {
  const { die, radius, angle, distance, spin, yaw, hop } = rolling;
  const shape = getShape(die.shape);
  const size = radius * shape.scale;
  const progress = Math.min(1, Math.max(0, time / rolling.duration));
  const left = 1 - progress;
  const remaining = distance * left ** 2.2;
  const direction: Vector = [Math.cos(angle), Math.sin(angle), 0];
  const axis: Vector = [-direction[1], direction[0], 0];

  const resting = multiply(
    rotation([0, 0, 1], yaw + spin * left ** 2),
    getRestingOrientation(die.shape, die.value),
  );
  const orientation = multiply(rotation(axis, -remaining / size), resting);
  const lowest = Math.min(
    ...shape.vertices.map((vertex) => apply(orientation, vertex)[2]),
  );
  const bounce = hop * left ** 2 * Math.abs(Math.sin(progress * Math.PI * 4));
  const [dx, dy] = scale(direction, -remaining);
  return {
    die,
    radius: size,
    orientation,
    position: [rolling.x + dx, rolling.y + dy, -lowest * size + bounce],
  };
}
