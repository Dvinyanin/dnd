import { z } from 'zod';

export const diceSides = [4, 6, 8, 10, 12, 20, 100] as const;

export const diceSchema = z.strictObject({
  count: z.int().min(1).max(50),
  sides: z.literal(diceSides),
  modifier: z.int().min(-1000).max(1000),
});

export type Dice = z.infer<typeof diceSchema>;

export type LogEvent =
  | { kind: 'roll'; dice: Dice; results: number[] }
  | {
      kind: 'hp';
      characterName: string;
      amount: number;
      hp: number;
      tempHp: number;
      isPublic?: true;
    }
  | {
      kind: 'initiative';
      characterName: string;
      result: number;
      bonus: number;
      isPublic?: true;
    };

export type LogEntry = LogEvent & {
  id: number;
  time: number;
  author: string;
};

export const maxLogEntries = 200;
