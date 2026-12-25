import { queryOptions, useQuery } from '@tanstack/react-query';
import { authApi } from '@/api/endpoints';
import type { AuthOptions } from '@/api/types';

export const signInOptionsQuery = queryOptions({
  queryKey: ['auth-options'],
  queryFn: authApi.options,
  // Everything works without an answer too, so nobody should wait for this.
  retry: false,
});

/** What works on every server, whether or not it has said so. */
const BASICS: AuthOptions = { emailEnabled: false, ssoName: null, rolesManaged: false };

/** How people sign in to this server. `undefined` until it has answered. */
export function useSignInOptions(): AuthOptions | undefined {
  const { data, isPending } = useQuery(signInOptionsQuery);
  return isPending ? undefined : { ...BASICS, ...data };
}

/** Whether the server emails password links. `undefined` until it has answered. */
export function useEmailEnabled(): boolean | undefined {
  return useSignInOptions()?.emailEnabled;
}

/** What to call the provider in a sentence, also when the server does not say it. */
export function useProviderName(): string {
  return useSignInOptions()?.ssoName ?? 'the identity provider';
}
