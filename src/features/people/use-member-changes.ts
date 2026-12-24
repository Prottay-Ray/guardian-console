import { useMutation, useQueryClient } from '@tanstack/react-query';
import { membersApi, type MemberTarget } from '@/api/endpoints';
import type { AccessLevel } from '@/api/types';
import { useMe } from '@/features/auth';
import { membersQuery } from './queries';

interface MemberChange {
  userId: number;
  /** `null` removes the person. */
  accessLevel: AccessLevel | null;
}

/** Changes who has access. Someone who changes their own access sees the console change with it. */
export function useMemberChanges(
  target: MemberTarget,
  options: { onSuccess?: (change: MemberChange) => void; onError?: (error: Error) => void } = {},
) {
  const me = useMe();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, accessLevel }: MemberChange) =>
      accessLevel === null
        ? membersApi(target).remove(userId)
        : membersApi(target).set(userId, accessLevel),
    onError: options.onError,
    onSuccess: async (_, change) => {
      options.onSuccess?.(change);
      await queryClient.invalidateQueries(
        change.userId === me.id ? {} : { queryKey: membersQuery(target).queryKey },
      );
    },
  });
}
