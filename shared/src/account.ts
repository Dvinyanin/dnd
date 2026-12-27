import { z } from 'zod';
import { nameSchema } from './character.ts';

export const loginSchema = z
  .string()
  .trim()
  .normalize()
  .toLowerCase()
  .regex(/^[\p{L}\d._-]{3,32}$/u);

export const passwordSchema = z.string().min(8).max(200);

export const accountSchema = z.strictObject({
  login: loginSchema,
  name: nameSchema,
  password: passwordSchema,
});

export type NewAccount = z.infer<typeof accountSchema>;

export type User = {
  id: string;
  login: string;
  name: string;
  isSystem: boolean;
};

export type UserSummary = Pick<User, 'id' | 'login' | 'name'>;

export type Member = {
  id: string;
  name: string;
  isOwner: boolean;
  isMaster: boolean;
};

export type PartySummary = {
  id: string;
  name: string;
  isOwner: boolean;
  isMaster: boolean;
};

export type InviteInfo = {
  invitedBy: string;
  partyName: string | null;
};
