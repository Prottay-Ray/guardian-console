import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { membersApi, type MemberTarget } from '@/api/endpoints';

const membersKey = (target: MemberTarget) => ['members', target] as const;

/** Only the people added to this project or flow itself, sorted by the server. */
export const membersQuery = (target: MemberTarget) =>
  queryOptions({
    queryKey: [...membersKey(target), 'list'],
    queryFn: async () => (await membersApi(target).list()).items,
  });

/** Everyone with access, whatever it comes from. Below the members, because it changes with them. */
export const accessQuery = (target: MemberTarget) =>
  queryOptions({
    queryKey: [...membersQuery(target).queryKey, 'access'],
    queryFn: async () => (await membersApi(target).listAccess()).items,
  });

export const candidatesQuery = (target: MemberTarget, text: string) =>
  queryOptions({
    // Below the members, because each candidate has the level of the member.
    queryKey: [...membersQuery(target).queryKey, 'candidates', text],
    queryFn: async () => (await membersApi(target).findCandidates(text)).items,
    placeholderData: keepPreviousData,
    // The server refuses to list everyone.
    enabled: text !== '',
  });
