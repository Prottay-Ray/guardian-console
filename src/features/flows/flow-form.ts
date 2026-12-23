import { z } from 'zod';
import { DESCRIPTION_LENGTH, NAME_LENGTH } from '@/api/limits';

export const flowSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  description: z.string().max(DESCRIPTION_LENGTH, `Use at most ${DESCRIPTION_LENGTH} characters`),
});
