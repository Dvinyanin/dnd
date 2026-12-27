import { z } from 'zod';

export const idSchema = z.string().regex(/^[\w-]{8,64}$/);

export const idsSchema = z.array(idSchema).min(1).max(200);

export const coordinateSchema = z.number().min(-1_000_000).max(1_000_000);

export const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
