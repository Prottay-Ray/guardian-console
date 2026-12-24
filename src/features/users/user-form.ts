import { z } from 'zod';
import type { UserRole } from '@/api/types';
import { NAME_LENGTH } from '@/api/limits';
import { emailSchema } from '@/features/auth';

export const userSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  role: z.enum(['MEMBER', 'ADMIN']),
});

export type UserValues = z.infer<typeof userSchema>;

/** The email is only chosen once. Nobody can change it later. */
export const newUserSchema = userSchema.extend({ email: emailSchema });

export type NewUserValues = z.infer<typeof newUserSchema>;

export const ROLES: Record<UserRole, { label: string; can: string }> = {
  MEMBER: { label: 'Member', can: 'Sees only the projects and flows that they are added to.' },
  ADMIN: {
    label: 'Administrator',
    can: 'Has full access to every project, and manages users, services, credentials and environments.',
  },
};
