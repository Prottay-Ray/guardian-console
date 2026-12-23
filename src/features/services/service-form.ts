import { z } from 'zod';
import { DESCRIPTION_LENGTH, MAX_GRACE_PERIOD_MS, NAME_LENGTH } from '@/api/limits';

export const DEFAULT_GRACE_PERIOD_MS = 86_400_000;

export const GRACE_PERIOD_HINT =
  'After a rotation the old secret keeps working for this long, so you can deploy the new one. Zero stops it at once.';

export const descriptionSchema = z
  .string()
  .max(DESCRIPTION_LENGTH, `Use at most ${DESCRIPTION_LENGTH} characters`);

export const gracePeriodSchema = z
  .number({ error: 'Enter a duration' })
  .min(0, 'Enter zero or more')
  .max(MAX_GRACE_PERIOD_MS, 'Use at most 365 days');

export const newServiceSchema = z.object({
  name: z
    .string()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`)
    .regex(
      /^[a-z0-9][a-z0-9._-]*$/,
      'Use lowercase letters, digits, dots, dashes and underscores, starting with a letter or digit',
    ),
  description: descriptionSchema,
  credentialRotationGracePeriodMs: gracePeriodSchema,
});

export const serviceSettingsSchema = newServiceSchema.omit({ name: true });
