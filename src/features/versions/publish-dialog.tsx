import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { flowsApi } from '@/api/endpoints';
import { ApiError, failureText } from '@/api/errors';
import type { EnforcementMode, Flow, FlowVersion, VersionDetail } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { nameOf, serviceNameOf } from '@/features/flow-graph';
import { MODE_LABELS, publishLabel, refreshFlows } from '@/features/flows';
import { useServiceNames } from '@/features/services';

interface PublishDialogProps {
  flow: Flow;
  live: FlowVersion | undefined;
  detail: VersionDetail;
  onClose: () => void;
}

export function PublishDialog({ flow, live, detail, onClose }: PublishDialogProps) {
  const { version, graph } = detail;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const serviceNames = useServiceNames();
  const publish = useMutation({
    mutationFn: () => flowsApi.publish(flow.id, version.id),
    onSuccess: async () => {
      toast.success(`Version ${version.version} is live`);
      await navigate({ to: '/flows/$flowId', params: { flowId: flow.id } });
    },
    // Even after a failure the version may be live, for example when the answer got lost.
    onSettled: () => refreshFlows(queryClient),
  });
  const services = [...new Set(graph.stages.map((it) => it.serviceId))].map((id) =>
    serviceNameOf({ serviceNames }, id),
  );
  const startsBlocking =
    version.enforcementMode === 'ENFORCE' && live?.enforcementMode !== 'ENFORCE';
  const stopsBlocking =
    live?.enforcementMode === 'ENFORCE' && version.enforcementMode !== 'ENFORCE';
  const issues = publish.error instanceof ApiError ? publish.error.flowIssues?.errors : undefined;
  const stageOf = (key: string | null) => graph.stages.find((it) => it.stageKey === key);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !publish.isPending) {
          onClose();
        }
      }}
      title={`${publishLabel(version, live)}?`}
      footer={
        <>
          <Button onClick={onClose} disabled={publish.isPending}>
            Cancel
          </Button>
          <Button variant="primary" pending={publish.isPending} onClick={() => publish.mutate()}>
            {publishLabel(version, live)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
          <dt className="text-muted">Flow</dt>
          <dd className="break-words">{flow.name}</dd>
          <dt className="text-muted">Live now</dt>
          <dd>{live ? `Version ${live.version}` : 'Nothing'}</dd>
          <dt className="text-muted">Mode</dt>
          <dd>{modeText(live?.enforcementMode, version.enforcementMode)}</dd>
          <dt className="text-muted">Services</dt>
          <dd className="break-words">{services.join(', ')}</dd>
        </dl>
        {startsBlocking && (
          <Notice tone="warning">
            Guardian will block requests that break this flow.
            {live
              ? ' The live version lets them through.'
              : ' Consider publishing in Monitor mode first to see what would be blocked.'}
          </Notice>
        )}
        {stopsBlocking && (
          <Notice tone="warning">
            Guardian will stop blocking requests that break this flow. The live version blocks them.
          </Notice>
        )}
        <p>
          New runs use version {version.version}. Runs that have already started stay on the version
          they started with.
        </p>
        {publish.isError && (
          <Notice tone="danger">
            {failureText(publish.error)}
            {issues && (
              <ul className="mt-1 list-disc pl-5">
                {issues.map((issue, index) => {
                  const stage = stageOf(issue.stageKey);
                  return (
                    <li key={index}>
                      {stage && `${nameOf(stage)}: `}
                      {issue.message}
                    </li>
                  );
                })}
              </ul>
            )}
          </Notice>
        )}
      </div>
    </Dialog>
  );
}

function modeText(from: EnforcementMode | undefined, to: EnforcementMode): string {
  return from === undefined || from === to
    ? MODE_LABELS[to]
    : `${MODE_LABELS[from]} changes to ${MODE_LABELS[to]}`;
}
