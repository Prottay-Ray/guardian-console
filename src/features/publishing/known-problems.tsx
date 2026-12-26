import { useQueries, useQuery } from '@tanstack/react-query';
import type { Environment, FlowSetting, PublicationWarning } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { environmentsQuery } from '@/features/environments';
import {
  audienceText,
  healthOf,
  HealthProblems,
  publicationCheckQuery,
  rolloutQuery,
  type Health,
} from '@/features/flows';
import { plural } from '@/lib/format';
import type { Publishing } from './use-publish';

/** What the running services say about a version at one place where it is on already. */
export interface PlaceHealth {
  setting: FlowSetting;
  environment: Environment;
  health: Health;
}

/**
 * What is known to not work with the version before it is published: from the instances that would get
 * it, and from the places where it runs already.
 */
export function useKnownProblems({ flow, version, environment, after }: Publishing) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const running = flow.settings.filter((it) => it.enabled && it.versionId === version?.id);
  const environmentIds = [...new Set(running.map((it) => it.environmentId))];
  const rollouts = useQueries({
    queries: environmentIds.map((id) => rolloutQuery(flow.id, id)),
  });
  const check = useQuery({
    ...publicationCheckQuery(flow.id, environment?.id ?? 0, {
      versionId: version?.id ?? 0,
      audienceIds: after?.audienceIds ?? [],
    }),
    enabled: environment !== undefined && version !== undefined,
  });
  const places: PlaceHealth[] = running.flatMap((setting) => {
    const rollout = rollouts[environmentIds.indexOf(setting.environmentId)]?.data;
    const place = environments.find((it) => it.id === setting.environmentId);
    return rollout && place
      ? [{ setting, environment: place, health: healthOf(setting, rollout) }]
      : [];
  });
  const warnings = check.data?.warnings ?? [];
  return {
    places,
    warnings,
    /** Nobody knows, which is not the same as no warning. */
    couldNotCheck: check.isError || rollouts.some((it) => it.isError),
    /** Whether it is known that the flow would not do there what its mode promises. */
    isBroken:
      warnings.length > 0 ||
      places.some((it) => it.environment.id === environment?.id && it.health.problems.length > 0),
  };
}

export type KnownProblemsOfVersion = ReturnType<typeof useKnownProblems>;

interface KnownProblemsProps {
  publishing: Publishing;
  known: KnownProblemsOfVersion;
}

/** Shown before publishing, because afterwards real requests are the first to find out. */
export function KnownProblems({ publishing, known }: KnownProblemsProps) {
  const { environment, version, mode } = publishing;
  const { places, warnings, couldNotCheck } = known;
  if (!environment || !version) {
    return null;
  }
  const isTold = (code: string, serviceId: number) =>
    warnings.some((it) => it.code === code && it.serviceId === serviceId);
  return (
    <>
      {warnings.length > 0 && (
        <Notice tone={mode === 'ENFORCE' ? 'danger' : 'warning'}>
          <p className="font-medium">
            Version {version.version} would not work completely in {environment.name}
          </p>
          <ul className="mt-1 flex flex-col gap-2">
            {warnings.map((warning) => (
              <Warning key={`${warning.code} ${warning.serviceId}`} warning={warning} />
            ))}
          </ul>
        </Notice>
      )}
      {places.map(({ setting, environment: place, health }) => {
        const isHere = place.id === environment.id;
        const target = setting.audienceIds.length > 0 ? ` for ${audienceText(setting)}` : '';
        return (
          <HealthProblems
            key={setting.id}
            // The warning above says the same about the place where the version goes.
            problems={health.problems.filter(
              (it) => !isHere || !isTold(it.code, it.service.serviceId),
            )}
            mode={isHere ? mode : setting.enforcementMode}
            title={`Version ${version.version} does not work completely in ${place.name}${target}`}
          />
        );
      })}
      {couldNotCheck && (
        <Notice>
          Whether the version works with the running services could not be loaded, so nothing is
          known about that.
        </Notice>
      )}
    </>
  );
}

function Warning({ warning }: { warning: PublicationWarning }) {
  return (
    <li>
      <span className="font-medium">{warning.serviceName}</span>{' '}
      <span className="text-xs text-muted">{plural(warning.instances, 'instance')}</span>
      <p>{warning.message}.</p>
    </li>
  );
}
