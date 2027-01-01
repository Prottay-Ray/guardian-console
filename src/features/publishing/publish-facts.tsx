import type { ReactNode } from 'react';
import type {
  Environment,
  Flow,
  FlowSetting,
  PublicationState,
  Publication,
  ServiceConnection,
} from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import {
  audienceText,
  FIRST_REQUEST_DELAY,
  FIRST_REQUEST_LATER,
  isWaiting,
  MODE_LABELS,
  theStages,
  stagesWithoutRequest,
  type Health,
} from '@/features/flows';
import { plural } from '@/lib/format';
import { textFor } from '@/lib/known';

export interface Fact {
  text: ReactNode;
  /** Whether it is worth stopping for. */
  isWarning: boolean;
}

interface ServiceInstances {
  name: string;
  connectedInstances: number;
}

/** Whether the services of a version are there at all. Without them, publishing changes nothing. */
export function connectedFact(services: readonly ServiceInstances[]): Fact {
  const missing = services.filter((it) => it.connectedInstances === 0);
  const names = missing.map((it) => it.name).join(', ');
  if (missing.length > 0) {
    const there = services.length - missing.length;
    return {
      text:
        there === 0
          ? `No instance of ${names}, so nothing is checked yet`
          : `${there} of ${services.length} services. No instance of ${names}`,
      isWarning: true,
    };
  }
  const instances = services.reduce((sum, it) => sum + it.connectedInstances, 0);
  const [first] = services;
  const who = services.length === 1 && first ? first.name : `All ${services.length} services`;
  return { text: `${who}, ${plural(instances, 'instance')}`, isWarning: false };
}

/**
 * Whether real requests have reached every stage of the version. What nobody has tried may not work. The
 * place where it goes says most, then the last one before it.
 */
export function requestsFact(
  target: Environment,
  places: readonly { setting: FlowSetting; environment: Environment; health: Health }[],
): Fact {
  const place = places.find((it) => it.environment.id === target.id) ?? places.at(-1);
  if (!place) {
    return { text: 'Not known', isWarning: true };
  }
  const { stages } = place.health;
  const idle = stagesWithoutRequest(place.health);
  const { name } = place.environment;
  if (idle.length > 0) {
    const where = idle.length === stages.length ? '' : ` at ${theStages(idle)}`;
    return {
      text: `No request yet${where} in ${name}. ${isWaiting(place.setting) ? FIRST_REQUEST_LATER : FIRST_REQUEST_DELAY}`,
      isWarning: true,
    };
  }
  return { text: `Every stage has had requests in ${name}`, isWarning: false };
}

export function instancesIn(
  connections: readonly ServiceConnection[],
  environmentId: number,
): number {
  return connections.find((it) => it.environmentId === environmentId)?.connectedInstances ?? 0;
}

const isOn = (state: PublicationState | null, versionId: number): state is PublicationState =>
  state !== null && state.enabled && state.versionId === versionId;

/** Where else a version runs, or ran last. `publications` are newest first. */
export function elsewhereFact(
  flow: Flow,
  versionId: number,
  environments: readonly Environment[],
  publications: readonly Publication[],
): Fact {
  const running = environments.flatMap((environment) =>
    flow.settings
      .filter((it) => it.environmentId === environment.id && isOn(it, versionId))
      .map((it) => {
        const target = it.audienceIds.length > 0 ? ` for ${audienceText(it)}` : '';
        return `${environment.name}${target} (${textFor(MODE_LABELS, it.enforcementMode)}${isWaiting(it) ? ', waits' : ''})`;
      }),
  );
  if (running.length > 0) {
    return { text: running.join(', '), isWarning: false };
  }
  for (const { before, environmentId, publishedAt } of publications) {
    const environment = environments.find((it) => it.id === environmentId);
    if (environment && isOn(before, versionId)) {
      return {
        text: (
          <>
            {environment.name}, until <DateTime at={publishedAt} />
          </>
        ),
        isWarning: false,
      };
    }
  }
  return { text: 'Not yet in another environment', isWarning: true };
}

/** Whether a version was watched in Monitor for the whole environment. Newest first, of one environment. */
export function monitorFact(versionId: number, publications: readonly Publication[]): Fact {
  const isMonitored = (state: PublicationState | null) =>
    isOn(state, versionId) && state.enforcementMode === 'MONITOR' && state.audienceIds.length === 0;
  const start = publications.findIndex((it) => isMonitored(it.after) && !isMonitored(it.before));
  const began = publications[start];
  if (!began) {
    return { text: 'This version was never in Monitor here', isWarning: true };
  }
  const ended = publications
    .slice(0, start)
    .findLast((it) => isMonitored(it.before) && !isMonitored(it.after));
  const since = <DateTime at={began.publishedAt} />;
  return {
    text: ended ? (
      <>
        {since} to <DateTime at={ended.publishedAt} />
      </>
    ) : (
      <>Since {since}</>
    ),
    isWarning: false,
  };
}
