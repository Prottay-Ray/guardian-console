import type { ReactNode } from 'react';
import type { EnforcementMode } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { formatTime } from '@/lib/format';
import { useIsAhead } from '@/lib/use-moments';
import { listed, MONITORED_FLOWS_PROPERTY, type HealthProblem } from './health';
import {
  blocksEverybody,
  monitoredText,
  problemTexts,
  usesOlderSetting,
  usesOlderVersion,
} from './health-problem-text';
import { useHealth, type HealthRequest } from './use-health';

interface HealthProblemsProps {
  problems: readonly HealthProblem[];
  mode: EnforcementMode;
  /** What it is about, such as "Version 3" or "This stage". */
  subject: string;
  /** Follows on what does not work, such as " in Production". */
  where?: string;
  /** The name of the stage stands beside it and is not repeated. */
  isOneStage?: boolean;
  /** From when new runs use the version. `null` for a plan, so that nothing is said about now. */
  effectiveAt: string | null;
  /** `warning` where it is told as a hint. */
  tone?: 'danger' | 'warning';
  className?: string | undefined;
}

/**
 * Everything that does not work: what, where, in how many instances, and what to do. A service that goes
 * on with an older version or setting is told apart, because users notice nothing of it.
 */
export function HealthProblems({
  problems,
  mode,
  subject,
  where = '',
  isOneStage = false,
  effectiveAt,
  tone = 'danger',
  className,
}: HealthProblemsProps) {
  const broken = problems.filter((it) => !usesOlderVersion(it));
  const isAhead = useIsAhead(effectiveAt ?? '');
  const isUrgent =
    tone === 'danger' && effectiveAt !== null && broken.some((it) => blocksEverybody(it, mode));
  const urgentText = isAhead
    ? `Users will be blocked from ${formatTime(effectiveAt ?? '')} on. `
    : 'Users are blocked now. ';
  const shared = { mode, isOneStage, isAhead, className };
  return (
    <>
      <ProblemNotice
        {...shared}
        tone={tone}
        problems={broken}
        title={`${isUrgent ? urgentText : ''}${subject} does not work${isOneStage ? '' : ' completely'}${where}`}
      />
      <ProblemNotice
        {...shared}
        tone="warning"
        problems={problems.filter((it) => usesOlderVersion(it) && !usesOlderSetting(it))}
        title={`${subject} ${isOneStage ? 'still runs in an older version' : 'is not used by every service yet'}${where}`}
      />
      <ProblemNotice
        {...shared}
        tone="warning"
        problems={problems.filter(usesOlderSetting)}
        title={
          isOneStage
            ? `${subject} still follows an older setting${where}`
            : `Changes of the setting do not reach every service${where}`
        }
      />
    </>
  );
}

interface ProblemNoticeProps {
  problems: readonly HealthProblem[];
  mode: EnforcementMode;
  title: ReactNode;
  isOneStage: boolean;
  isAhead: boolean;
  tone: 'danger' | 'warning';
  className: string | undefined;
}

function ProblemNotice(props: ProblemNoticeProps) {
  const { problems, mode, title, isOneStage, isAhead, tone, className } = props;
  if (problems.length === 0) {
    return null;
  }
  return (
    <Notice tone={tone} className={className}>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 flex flex-col gap-2">
        {problemTexts(problems, mode, isAhead).map(({ subjects, what, toDo, instances }) => (
          <li key={`${what} ${instances}`}>
            {!isOneStage && <span className="font-medium">{listed(subjects, 10)} </span>}
            <span className="text-xs text-muted">{instances}</span>
            <p>
              {what} <span className="font-medium">{toDo}</span>
            </p>
          </li>
        ))}
      </ul>
    </Notice>
  );
}

interface MonitoredNoticeProps {
  monitoring: readonly HealthProblem[];
  /** Such as " in Production". */
  where?: string;
  className?: string | undefined;
}

/** Amber and not red, because somebody decided it. Without it, Enforce would promise too much. */
export function MonitoredNotice({ monitoring, where, className }: MonitoredNoticeProps) {
  return monitoring.map((problem) => (
    <Notice key={problem.service.serviceId} tone="warning" className={className}>
      <p className="font-medium">{monitoredText(problem, where)}</p>
      <p>
        Its requests are not blocked. Whoever runs {problem.service.serviceName} decided that with{' '}
        <code>{MONITORED_FLOWS_PROPERTY}</code>.
      </p>
    </Notice>
  ));
}

/**
 * Why a setting does not do what it promises. One that is off promises nothing, unless a service does not
 * know that and goes on.
 */
export function SettingProblems(
  props: HealthRequest & Pick<HealthProblemsProps, 'where' | 'className'>,
) {
  const { setting, where, className } = props;
  const { health } = useHealth(props);
  return (
    health && (
      <>
        <HealthProblems
          problems={setting.enabled ? health.problems : health.problems.filter(usesOlderSetting)}
          mode={setting.enforcementMode}
          effectiveAt={setting.effectiveAt}
          subject={`Version ${setting.version}`}
          where={where}
          className={className}
        />
        {setting.enabled && (
          <MonitoredNotice monitoring={health.monitoring} where={where} className={className} />
        )}
      </>
    )
  );
}
