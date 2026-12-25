import type { AllowedNetwork } from '@/api/types';

/** Without any network in the list, a service may connect from everywhere. */
export type NetworkEffect = 'restricts' | 'opens' | 'changes' | 'none';

export interface NetworkChanges {
  added: string[];
  removed: string[];
  effect: NetworkEffect;
  /** Whether a service that can connect now may not be able to afterwards. */
  canLockOut: boolean;
}

/** What saving a list would do, in terms of who can connect. */
export function networkChanges(
  before: readonly AllowedNetwork[],
  after: readonly AllowedNetwork[],
): NetworkChanges {
  const names = (list: readonly AllowedNetwork[]) => list.map((it) => it.network);
  const added = names(after).filter((it) => !names(before).includes(it));
  const removed = names(before).filter((it) => !names(after).includes(it));
  const isOpen = after.length === 0;
  if (before.length === 0) {
    return { added, removed, effect: isOpen ? 'none' : 'restricts', canLockOut: !isOpen };
  }
  if (isOpen) {
    return { added, removed, effect: 'opens', canLockOut: false };
  }
  const isSame = added.length + removed.length === 0;
  return {
    added,
    removed,
    effect: isSame ? 'none' : 'changes',
    canLockOut: removed.length > 0,
  };
}
