import type { Environment, EnvironmentType, Flow, FlowSetting, FlowVersion } from '@/api/types';
import { settingsIn } from '@/features/flows';
import { known } from '@/lib/known';

const IMPORTANCE: Record<EnvironmentType, number> = { PRODUCTION: 0, STAGING: 1, DEVELOPMENT: 2 };

/** One that only a newer server knows comes last. */
function rankOf({ type }: Environment): number {
  return known(IMPORTANCE, type) ?? Infinity;
}

/**
 * The version that says best what a flow does: the one that most people meet. Without one that runs,
 * it is the newest.
 */
export function shownVersion(
  flow: Flow,
  environments: readonly Environment[],
  versions: readonly FlowVersion[],
): {
  version: FlowVersion | undefined;
  environment: Environment | undefined;
  /** What the version was chosen for. */
  setting: FlowSetting | undefined;
} {
  const byImportance = environments.toSorted((a, b) => rankOf(a) - rankOf(b));
  for (const environment of byImportance) {
    // The setting for the whole environment comes first.
    const setting = settingsIn(flow, environment.id).find((it) => it.enabled);
    const version = setting && versions.find((it) => it.id === setting.versionId);
    if (version) {
      return { version, environment, setting };
    }
  }
  return { version: versions[0], environment: undefined, setting: undefined };
}
