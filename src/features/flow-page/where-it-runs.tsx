import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import type { Environment, Flow, FlowSetting } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import {
  audienceText,
  effectiveFrom,
  MODE_EFFECTS,
  ModeLabel,
  HealthState,
  settingsIn,
  SettingProblems,
  TakesEffect,
  useHealth,
} from '@/features/flows';
import { known } from '@/lib/known';
import { useIsAhead } from '@/lib/use-moments';

const SHOWN_SETTINGS = 4;

interface WhereItRunsProps {
  flow: Flow;
  environments: readonly Environment[];
}

/** Every environment with its version and mode, to read and not to change. */
export function WhereItRuns({ flow, environments }: WhereItRunsProps) {
  const shown = environments.filter(
    (it) => it.status === 'ACTIVE' || settingsIn(flow, it.id).length > 0,
  );
  return (
    <section aria-label="Where it runs">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base">Where it runs</h2>
        <SettingsLink flow={flow}>
          {hasAccess(flow, 'EDITOR') ? 'Change settings' : 'All settings'}
        </SettingsLink>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {shown.map((environment) => {
          const settings = settingsIn(flow, environment.id);
          return (
            <li key={environment.id} className="py-2.5">
              <h3>{environment.name}</h3>
              {settings.length === 0 && <p className="text-muted">Does not run here</p>}
              {settings.slice(0, SHOWN_SETTINGS).map((setting) => (
                <Setting key={setting.id} flow={flow} setting={setting} />
              ))}
              {settings.length > SHOWN_SETTINGS && (
                <SettingsLink flow={flow}>
                  {settings.length - SHOWN_SETTINGS} more for other audiences
                </SettingsLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SettingsLink({ flow, children }: { flow: Flow; children: ReactNode }) {
  return (
    <Link
      to="/flows/$flowId"
      params={{ flowId: flow.id }}
      search={{ tab: 'environments' }}
      className={textLink()}
    >
      {children}
    </Link>
  );
}

function Setting({ flow, setting }: { flow: Flow; setting: FlowSetting }) {
  const isForAll = setting.audienceIds.length === 0;
  const { health } = useHealth({ flowId: flow.id, setting });
  const isAhead = useIsAhead(setting.effectiveAt);
  return (
    <div className="mt-0.5">
      {!isForAll && (
        <div className="mt-1.5 font-mono text-xs break-words">{audienceText(setting)}</div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: setting.versionId }}
          className={textLink({ variant: 'title' })}
        >
          Version {setting.version}
        </Link>
        {setting.enabled ? (
          <ModeLabel mode={setting.enforcementMode} />
        ) : (
          <span className="text-muted">Switched off</span>
        )}
        <TakesEffect at={effectiveFrom([setting])} />
      </div>
      {/* Only what is true now, at every stage and in every instance. */}
      {setting.enabled && isForAll && !isAhead && health?.isWorking && (
        <p className="text-xs text-muted">{known(MODE_EFFECTS, setting.enforcementMode)}</p>
      )}
      <SettingProblems flowId={flow.id} setting={setting} className="my-1.5" />
      <HealthState flowId={flow.id} setting={setting} />
    </div>
  );
}
