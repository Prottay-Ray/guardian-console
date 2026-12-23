import { z } from 'zod';
import type { UserRole } from '@/api/types';
import { EMAIL_LENGTH, NAME_LENGTH } from '@/api/limits';

export const userSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  email: z
    .email('Enter a valid email address')
    .max(EMAIL_LENGTH, `Use at most ${EMAIL_LENGTH} characters`),
  role: z.enum(['VIEWER', 'EDITOR', 'ADMIN']),
});

export type UserValues = z.infer<typeof userSchema>;

export const ROLES: Record<UserRole, { label: string; can: string }> = {
  VIEWER: { label: 'Viewer', can: 'Sees flows, versions and services.' },
  EDITOR: { label: 'Editor', can: 'Also builds, finalizes and publishes flows.' },
  ADMIN: { label: 'Administrator', can: 'Also manages services, credentials and users.' },
};
