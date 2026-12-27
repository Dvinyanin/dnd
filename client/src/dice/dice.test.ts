import type { LogEntry } from '@dnd/shared';
import { expect, test } from 'vite-plus/test';
import { getFrame, getRollDuration, planRoll } from './dice-motion.ts';
import { apply, getShape, type ShapeKind } from './dice-shapes.ts';
import { createThrow, getDieLabel } from './dice-throw.ts';

const facesByKind: Record<ShapeKind, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
};

const kinds = Object.keys(facesByKind) as ShapeKind[];

const base = { id: 1, time: 0, author: 'Bob' };

const roll = (sides: 6 | 20 | 100, ...results: number[]): LogEntry => ({
  ...base,
  kind: 'roll',
  dice: { count: results.length, sides, modifier: 0 },
  results,
});

test('every die has all its faces, and opposite ones add up', () => {
  for (const kind of kinds) {
    const { faces, vertices } = getShape(kind);
    const count = facesByKind[kind];
    expect(faces, kind).toHaveLength(count);
    if (kind === 'd4') {
      expect(vertices).toHaveLength(4);
      continue;
    }
    const values = faces.map(({ value }) => value);
    expect(new Set(values), kind).toEqual(
      new Set(Array.from({ length: count }, (_, index) => index + 1)),
    );
    for (const { value, center } of faces) {
      const opposite = faces.find((other) =>
        other.center.every((part, axis) => {
          return Math.abs(part + (center[axis] ?? 0)) < 1e-6;
        }),
      );
      expect(opposite?.value, `${kind} ${value}`).toBe(count + 1 - value);
    }
  }
});

test('every die stops with the rolled value on top', () => {
  for (const shape of kinds) {
    for (let value = 1; value <= facesByKind[shape]; value += 1) {
      const plan = planRoll([{ shape, value }], 1000, 700, () => 0.7);
      const [rolling] = plan;
      if (!rolling) throw new Error('No die');
      const time = getRollDuration(plan);
      const { orientation, position } = getFrame(rolling, time);
      expect(position[0]).toBeCloseTo(rolling.x);
      expect(position[1]).toBeCloseTo(rolling.y);

      const { faces, vertices } = getShape(shape);
      const heights =
        shape === 'd4'
          ? vertices.map((vertex) => apply(orientation, vertex)[2])
          : faces.map((face) => apply(orientation, face.center)[2]);
      const top = heights.indexOf(Math.max(...heights));
      const shown = shape === 'd4' ? top + 1 : faces[top]?.value;
      expect(shown, `${shape} ${value}`).toBe(value);
    }
  }
});

test('a hundred-sided die is a pair of ten-sided ones', () => {
  const labels = (result: number) =>
    createThrow([roll(100, result)])?.dice.map(({ value, digits }) =>
      getDieLabel(value, digits),
    );
  expect(labels(57)).toEqual(['50', '7']);
  expect(labels(7)).toEqual(['00', '7']);
  expect(labels(40)).toEqual(['40', '0']);
  expect(labels(100)).toEqual(['00', '0']);
});

test('a throw takes dice from rolls and initiative but not from damage', () => {
  const damage: LogEntry = {
    ...base,
    kind: 'hp',
    characterName: 'Elf',
    amount: 3,
    hp: 7,
    tempHp: 0,
  };
  const initiative = (characterName: string, result: number): LogEntry => ({
    ...base,
    kind: 'initiative',
    characterName,
    result,
    bonus: 2,
  });
  expect(createThrow([])).toBeNull();
  expect(createThrow([damage])).toBeNull();
  expect(createThrow([roll(6, 2, 5)])?.dice).toEqual([
    { shape: 'd6', value: 2 },
    { shape: 'd6', value: 5 },
  ]);
  expect(createThrow([initiative('Elf', 9)])?.dice).toEqual([
    { shape: 'd20', value: 9 },
  ]);
  const both = createThrow([initiative('Elf', 9), initiative('Orc', 20)]);
  expect(both?.dice.map(({ caption }) => caption)).toEqual([
    { name: 'Elf', total: 11 },
    { name: 'Orc', total: 22 },
  ]);
});

test('a throw shows both dice of an advantage and all the dice of damage', () => {
  const check = (
    dice: { sides: number; results: number[] }[],
    dropped?: number,
  ): LogEntry => ({
    ...base,
    kind: 'check',
    characterName: 'Elf',
    title: 'Stealth',
    dice,
    bonus: 3,
    ...(dropped !== undefined && { dropped }),
  });
  const d20 = check([{ sides: 20, results: [15] }], 4);
  expect(createThrow([d20])?.dice).toEqual([
    { shape: 'd20', value: 15 },
    { shape: 'd20', value: 4, isDropped: true },
  ]);
  const damage = check([
    { sides: 8, results: [2, 7] },
    { sides: 4, results: [1] },
  ]);
  expect(createThrow([damage])?.dice.map(({ shape }) => shape)).toEqual([
    'd8',
    'd8',
    'd4',
  ]);
  expect(createThrow([check([])])).toBeNull();
});

test('any number of dice fits into the window', () => {
  for (const count of [1, 2, 7, 50, 100]) {
    const dice = Array.from({ length: count }, () => ({
      shape: 'd6' as const,
      value: 1,
    }));
    for (const { x, y, radius } of planRoll(dice, 1000, 700, () => 1)) {
      expect(Math.abs(x) + radius).toBeLessThan(500);
      expect(Math.abs(y) + radius).toBeLessThan(350);
    }
  }
});
