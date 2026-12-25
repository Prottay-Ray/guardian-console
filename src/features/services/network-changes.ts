import type { AllowedNetwork, ServiceInstance } from '@/api/types';
import { isInNetwork } from '@/lib/ip-networks';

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

/**
 * The connected instances that a list would refuse. `null` when this cannot be told, for
 * example because of a typing mistake that the server reports once the list is saved.
 */
export function refusedInstances(
  connected: readonly ServiceInstance[],
  networks: readonly AllowedNetwork[],
): ServiceInstance[] | null {
  if (networks.length === 0) {
    return [];
  }
  const refused: ServiceInstance[] = [];
  for (const instance of connected) {
    const matches = networks.map(({ network }) => isInNetwork(instance.address, network));
    if (matches.includes(null)) {
      return null;
    }
    if (!matches.includes(true)) {
      refused.push(instance);
    }
  }
  return refused;
}

/** Every address once, with the number of instances behind it. */
export function addressesOf(instances: readonly ServiceInstance[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { address } of instances) {
    counts.set(address, (counts.get(address) ?? 0) + 1);
  }
  return counts;
}
