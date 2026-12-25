import { z } from 'zod';
import { MAX_PROJECTS_PER_AGENT_TOKEN, NAME_LENGTH } from '@/api/limits';
import type { NewAgentToken } from '@/api/types';

/** The fields have the names of the server, so that its messages find them. */
export const tokenSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name')
      .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
    expiresInDays: z.number(),
    allProjects: z.boolean(),
    projectIds: z
      .array(z.number())
      .max(MAX_PROJECTS_PER_AGENT_TOKEN, `Choose at most ${MAX_PROJECTS_PER_AGENT_TOKEN} projects`),
    readOnly: z.boolean(),
  })
  .refine((values) => values.allProjects || values.projectIds.length > 0, {
    path: ['projectIds'],
    error: 'Choose at least one project',
  });

export type TokenValues = z.infer<typeof tokenSchema>;

/** Shorter is safer, so the shortest is first. */
export const LIFETIMES = [7, 30, 90].map((days) => ({ value: days, label: `${days} days` }));
export const DEFAULT_LIFETIME = 30;

export function toRequest({ allProjects, projectIds, ...values }: TokenValues): NewAgentToken {
  return allProjects ? values : { ...values, projectIds };
}
