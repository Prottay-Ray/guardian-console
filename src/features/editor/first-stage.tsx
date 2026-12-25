import { MousePointerClick } from 'lucide-react';
import { AddStageButton } from './add-stage-menu';
import { AssignServiceButton } from './assign-service';
import { NO_SERVICE_HINT, useProjectServices } from './project-services';

/** What an empty flow shows, on the canvas and in the outline. */
export function FirstStage({ hint }: { hint?: string }) {
  const services = useProjectServices().data;
  const hasService = !services || services.some((service) => service.status === 'ACTIVE');
  return (
    <div className="max-w-md rounded-xl border-2 border-dashed border-line-medium bg-surface px-10 py-9 text-center">
      <MousePointerClick className="mx-auto mb-3 size-6 text-muted" aria-hidden />
      <h2 className="text-base">Start with the first request</h2>
      <p className="mt-1 text-muted">
        Each request of the flow is a stage. Then add the ones that may follow, each connected to
        the one before.
      </p>
      {!hasService && <p className="mt-3">{NO_SERVICE_HINT}</p>}
      {/* On the canvas, the rest of the card lets the pointer through. */}
      <div className="pointer-events-auto mx-auto mt-4 w-fit">
        {hasService ? <AddStageButton isFirst /> : <AssignServiceButton />}
      </div>
      {hasService && hint && <p className="mt-3 text-xs text-muted">{hint}</p>}
    </div>
  );
}
