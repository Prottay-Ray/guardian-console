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
  role: z.enum(['MEMBER', 'ADMIN']),
});

export type UserValues = z.infer<typeof userSchema>;

export const ROLES: Record<UserRole, { label: string; can: string }> = {
  MEMBER: { label: 'Member', can: 'Sees only the projects and flows that they are added to.' },
  ADMIN: {
    label: 'Administrator',
    can: 'Has full access to every project, and manages users, services, credentials and environments.',
  },
};
