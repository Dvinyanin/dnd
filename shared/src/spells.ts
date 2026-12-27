import type { Spell } from './spell.ts';
import data from './spells.json' with { type: 'json' };

export const spells = data as Spell[];
