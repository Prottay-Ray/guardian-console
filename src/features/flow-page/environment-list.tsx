import { useQuery } from '@tanstack/react-query';
import { Rocket } from 'lucide-react';
import { useState } from 'react';
import type { Environment, Flow, FlowSetting, FlowVersion } from '@/api/types';
import { hasAccess } from '@/api/access';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/page';
import { LoadingRows } from '@/components/ui/states';
import { environmentsQuery } from '@/features/environments';
import { settingsIn } from '@/features/flows';
import { canPublishTo, PublishDialog, type PublishStart } from '@/features/publishing';
import { SettingTable } from './setting-table';
import { useProblemsKnown } from './use-problems-known';

interface EnvironmentListProps {
  flow: Flow;
  versions: FlowVersion[];
}

/** Which version runs where, for whom and in which mode. */
export function EnvironmentList({ flow, versions }: EnvironmentListProps) {
  const environments = useQuery(environmentsQuery);
  const areProblemsKnown = useProblemsKnown(flow);
  const [publishing, setPublishing] = useState<PublishStart | null>(null);
  const shown = environments.data?.filter(
    (it) => it.status === 'ACTIVE' || settingsIn(flow, it.id).length > 0,
  );
  if (!shown) {
    return <QueryPanel query={environments}>{() => null}</QueryPanel>;
  }
  if (!areProblemsKnown) {
    return (
      <Panel>
        <LoadingRows />
      </Panel>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {shown.map((environment) => (
        <EnvironmentPanel
          key={environment.id}
          flow={flow}
          environment={environment}
          canRun={versions.some((it) => it.status === 'FINALIZED')}
          onPublish={() => setPublishing({ environmentId: environment.id })}
          onChange={(setting) => setPublishing({ setting })}
        />
      ))}
      {publishing && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={publishing}
          onClose={() => setPublishing(null)}
        />
      )}
    </div>
  );
}

interface EnvironmentPanelProps {
  flow: Flow;
  environment: Environment;
  /** Only a finalized version can be published. */
  canRun: boolean;
  onPublish: () => void;
  onChange: (setting: FlowSetting) => void;
}

function EnvironmentPanel(props: EnvironmentPanelProps) {
  const { flow, environment, canRun, onPublish, onChange } = props;
  const settings = settingsIn(flow, environment.id);
  const canPublish = canPublishTo(flow, environment);
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
        <h2 className="text-base">{environment.name}</h2>
        {environment.status === 'INACTIVE' && <StatusBadge status="INACTIVE" />}
        <p className="min-w-0 flex-1 text-muted">
          {settings.length === 0 && 'This flow does not run here yet.'}
        </p>
        {canPublish && canRun ? (
          <Button size="sm" aria-label={`Publish to ${environment.name}`} onClick={onPublish}>
            <Rocket aria-hidden /> Publish
          </Button>
        ) : (
          <span className="text-xs text-muted">{reasonNotToPublish(props)}</span>
        )}
      </div>
      {settings.length > 0 && (
        <div className="border-t border-line">
          <SettingTable
            flow={flow}
            environment={environment}
            settings={settings}
            canChange={canPublish}
            onChange={onChange}
          />
        </div>
      )}
    </Panel>
  );
}

/** Someone who can edit the flow expects the button, so its absence needs a reason. */
function reasonNotToPublish({ flow, environment, canRun }: EnvironmentPanelProps): string | null {
  if (!hasAccess(flow, 'EDITOR') || flow.status === 'ARCHIVED') {
    return null;
  }
  if (environment.status === 'INACTIVE') {
    return 'This environment is switched off.';
  }
  return canRun ? 'Only managers can publish here.' : 'Finalize a version to publish it.';
}
