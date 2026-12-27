import type { Monster } from './monster.ts';
import data from './bestiary.json' with { type: 'json' };

export const bestiary: Monster[] = data;
