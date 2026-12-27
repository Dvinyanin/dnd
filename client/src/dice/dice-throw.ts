import type { LogEntry } from '@dnd/shared';
import type { ShapeKind } from './dice-shapes.ts';

export type Die = {
  shape: ShapeKind;
  value: number;
  digits?: 'tens' | 'units';
  caption?: { name: string; total: number };
};

export type DiceThrow = {
  id: number;
  entries: LogEntry[];
  dice: Die[];
};

const shapesBySides: Partial<Record<number, ShapeKind>> = {
  4: 'd4',
  6: 'd6',
  8: 'd8',
  10: 'd10',
  12: 'd12',
  20: 'd20',
};

const toDigit = (value: number) => value % 10 || 10;

function toDice(sides: number, value: number): Die[] {
  const shape = shapesBySides[sides];
  if (shape) return [{ shape, value }];
  return [
    { shape: 'd10', value: toDigit(Math.floor(value / 10)), digits: 'tens' },
    { shape: 'd10', value: toDigit(value), digits: 'units' },
  ];
}

export function createThrow(added: LogEntry[]): DiceThrow | null {
  const entries = added.filter(({ kind }) => kind !== 'hp');
  const [first] = entries;
  if (!first) return null;
  const dice = entries.flatMap((entry): Die[] => {
    switch (entry.kind) {
      case 'roll':
        return entry.results.flatMap((value) =>
          toDice(entry.dice.sides, value),
        );
      case 'initiative': {
        const { characterName: name, result, bonus } = entry;
        const caption = { name, total: result + bonus };
        return [
          {
            shape: 'd20',
            value: result,
            ...(entries.length > 1 && { caption }),
          },
        ];
      }
      default:
        return [];
    }
  });
  return { id: first.id, entries, dice };
}

export function getDieLabel(value: number, digits?: Die['digits']): string {
  if (digits === 'tens') return `${value % 10}0`;
  if (digits === 'units') return String(value % 10);
  return String(value);
}
