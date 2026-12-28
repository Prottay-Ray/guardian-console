import { z } from 'zod';
import type { AuthOptions, User, UserRole } from '@/api/types';
import { NAME_LENGTH } from '@/api/limits';
import { emailSchema } from '@/features/auth';

export const userSchema = z.object({
  email: emailSchema,
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  role: z.enum(['MEMBER', 'ADMIN']),
  /** An administrator who signs in with a password while everybody else uses single sign-on. */
  emergency: z.boolean(),
});

export type UserValues = z.infer<typeof userSchema>;

// The server can have accepted an address that this form would refuse. It must not block other changes.
export function schemaFor({ email }: User) {
  return userSchema.extend({
    email: z.string().refine((value) => value === email || emailSchema.safeParse(value).success, {
      error: ({ input }) => emailSchema.safeParse(input).error?.issues[0]?.message,
    }),
  });
}

export const ROLES: Record<UserRole, { label: string; can: string }> = {
  MEMBER: { label: 'Member', can: 'Sees only the projects and flows that they are added to.' },
  ADMIN: {
    label: 'Administrator',
    can: 'Has full access to every project, and manages users, services, credentials and environments.',
  },
};

/** The provider never decides about an emergency account, because it does not know it. */
export function isRoleManaged(options: AuthOptions | undefined, user?: User): boolean {
  return options?.rolesManaged === true && !user?.emergency;
}

type Access = Pick<UserValues, 'role' | 'emergency'>;

/** Only administrators can be emergency accounts, also when the box was ticked before. */
export function accessOf({ role, emergency }: Access): Access {
  return { role, emergency: emergency && role === 'ADMIN' };
}
