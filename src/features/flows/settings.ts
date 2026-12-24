import type { Environment, Flow, FlowSetting } from '@/api/types';

/** Audience IDs are free of spaces and commas, so this reads as a list. */
export function audienceText({ audienceIds }: { audienceIds: readonly string[] }): string {
  return audienceIds.length === 0 ? 'Whole environment' : audienceIds.join(', ');
}

/** What a flow does in an environment: for all of it first, then for its audiences. */
export function settingsIn(flow: Flow, environmentId: number): FlowSetting[] {
  return flow.settings
    .filter((setting) => setting.environmentId === environmentId)
    .toSorted(
      (a, b) =>
        Number(a.audienceIds.length > 0) - Number(b.audienceIds.length > 0) ||
        audienceText(a).localeCompare(audienceText(b)),
    );
}

/** The environments that a flow or one of its versions is on in. */
export function environmentsRunning(
  flow: Flow,
  environments: readonly Environment[],
  versionId?: number,
): Environment[] {
  return environments.filter((environment) =>
    settingsIn(flow, environment.id).some(
      (setting) => setting.enabled && (versionId === undefined || setting.versionId === versionId),
    ),
  );
}
