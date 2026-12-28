import { Hourglass, TriangleAlert } from 'lucide-react';
import type { FlowSetting } from '@/api/types';
import { cn } from '@/lib/cn';
import { ModeLabel } from './mode-label';
import { isWaiting, runningNow, runsForAll } from './settings';

/** The one word that lists need. A version that waits for seconds is no problem, so it stays quiet. */
export function WaitsMark({
  start,
  className,
}: Pick<FlowSetting, 'start'> & { className?: string }) {
  const Icon = start.late ? TriangleAlert : Hourglass;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-normal tracking-normal whitespace-nowrap',
        start.late ? 'text-warning' : 'text-muted',
        className,
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {start.late ? 'still waits' : 'waits'}
    </span>
  );
}

/** What a setting does, such as "v2 Enforce". While its version waits, what applies now comes first. */
export function RunsLine({ setting }: { setting: FlowSetting }) {
  const now = isWaiting(setting) ? runningNow(setting) : [];
  const isSameMode =
    now.length > 0 && now.every((it) => it.enforcementMode === setting.enforcementMode);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      {now.map((state) => (
        <span
          key={`${state.versionId} ${state.enforcementMode} ${state.audienceIds.join()}`}
          className="inline-flex items-center gap-x-2"
        >
          <span className="font-medium">v{state.version}</span>
          <ModeLabel mode={state.enforcementMode} />
        </span>
      ))}
      {now.length > 0 && !runsForAll(setting) && (
        <span className="text-xs text-muted">for some audiences</span>
      )}
      {now.length > 0 && (
        <span className="text-muted">
          <span aria-hidden>→</span>
          <span className="sr-only">then</span>
        </span>
      )}
      <span className={cn(!isWaiting(setting) && 'font-medium')}>v{setting.version}</span>
      {!isSameMode && <ModeLabel mode={setting.enforcementMode} />}
      {isWaiting(setting) && <WaitsMark start={setting.start} />}
    </span>
  );
}
