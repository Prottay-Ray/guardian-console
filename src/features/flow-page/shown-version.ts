import type { Environment, EnvironmentType, Flow, FlowVersion } from '@/api/types';
import { settingsIn } from '@/features/flows';

const IMPORTANCE: Record<EnvironmentType, number> = { PRODUCTION: 0, STAGING: 1, DEVELOPMENT: 2 };

/**
 * The version that says best what a flow does: the one that most people meet. Without one that runs,
 * it is the newest.
 */
export function shownVersion(
  flow: Flow,
  environments: readonly Environment[],
  versions: readonly FlowVersion[],
): { version: FlowVersion | undefined; environment: Environment | undefined } {
  const byImportance = environments.toSorted((a, b) => IMPORTANCE[a.type] - IMPORTANCE[b.type]);
  for (const environment of byImportance) {
    // The setting for the whole environment comes first.
    const setting = settingsIn(flow, environment.id).find((it) => it.enabled);
    const version = setting && versions.find((it) => it.id === setting.versionId);
    if (version) {
      return { version, environment };
    }
  }
  return { version: versions[0], environment: undefined };
}
