import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { create } from 'zustand';
import { authApi } from '@/api/endpoints';
import { EMAIL_LENGTH } from '@/api/limits';

export const emailSchema = z
  .email('Enter a valid email address')
  .max(EMAIL_LENGTH, `Use at most ${EMAIL_LENGTH} characters`);

const authOptionsQuery = queryOptions({
  queryKey: ['auth-options'],
  queryFn: authApi.options,
  // Everything works without email too, so nobody should wait for this.
  retry: false,
});

/** Whether the server emails password links. `undefined` until it has answered. */
export function useEmailEnabled(): boolean | undefined {
  const { data, isPending } = useQuery(authOptionsQuery);
  return isPending ? undefined : (data?.emailEnabled ?? false);
}

/** Succeeds whether or not the account exists. */
export function useForgotPassword() {
  return useMutation({ mutationFn: authApi.forgotPassword, gcTime: 0 });
}

interface TypedEmail {
  email: string;
  remember: (email: string) => void;
}

/** What was typed before signing in. Kept in memory, because it must not end up in the address. */
export const useTypedEmail = create<TypedEmail>((set) => ({
  email: '',
  remember: (email) => set({ email }),
}));
