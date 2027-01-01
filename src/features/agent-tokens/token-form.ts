import { z } from 'zod';
import { NAME_LENGTH } from '@/api/limits';
import type { NewAgentToken } from '@/api/types';
import { reachRequest, type Reach } from './reach';

/** The fields have the names of the server, so that its messages find them. */
export const tokenSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  expiresInDays: z.number(),
  readOnly: z.boolean(),
  readsAuditLog: z.boolean(),
});

export type TokenValues = z.infer<typeof tokenSchema>;

/** Shorter is safer, so the shortest is first. */
export const LIFETIMES = [7, 30, 90].map((days) => ({ value: days, label: `${days} days` }));
export const DEFAULT_LIFETIME = 30;

/** `null` when nothing is chosen that the agent could reach. Then nothing must be sent. */
export function toRequest(values: TokenValues, reach: Reach): NewAgentToken | null {
  const reached = reachRequest(reach);
  return reached && { ...values, ...reached };
}
