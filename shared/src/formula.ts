import { z } from 'zod';
import { diceSides } from './log.ts';

export type DiceTerm = { count: number; sides: number };

export type Formula = { dice: DiceTerm[]; bonus: number };

const maxDice = 50;

export function parseFormula(text: string): Formula | null {
  const compact = text.toLowerCase().replaceAll('−', '-').replace(/\s+/g, '');
  if (compact === '') return { dice: [], bonus: 0 };
  if (!/^[+-]?\d*([кkd]\d+)?([+-]\d*([кkd]\d+)?)*$/.test(compact)) return null;
  const formula: Formula = { dice: [], bonus: 0 };
  for (const part of compact.match(/[+-]?[^+-]+/g) ?? []) {
    const isNegative = part.startsWith('-');
    const [count, sides] = part.replace(/^[+-]/, '').split(/[кkd]/);
    if (sides === undefined) {
      formula.bonus += Number(count) * (isNegative ? -1 : 1);
    } else {
      const known = diceSides.find((value) => value === Number(sides));
      if (isNegative || !known) return null;
      formula.dice.push({ count: Number(count || 1), sides: known });
    }
  }
  if (/[+-]$|[+-]{2}/.test(compact)) return null;
  const total = formula.dice.reduce((sum, { count }) => sum + count, 0);
  const isValid =
    total <= maxDice &&
    formula.dice.every(({ count }) => count > 0) &&
    Math.abs(formula.bonus) <= 1000;
  return isValid ? formula : null;
}

export const formulaSchema = z
  .string()
  .max(60)
  .refine((text) => parseFormula(text) !== null, 'Not a dice formula');
