import { GripVertical, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { memo, useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/search-input';
import { LoadingRows } from '@/components/ui/states';
import { TextButton } from '@/components/ui/text-link';
import { AccountMenu } from '@/features/account';
import { SERVICE_DRAG_TYPE } from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import { useEditor } from './editor-context';
import { NO_SERVICE_HINT, useProjectServices } from './project-services';

/** Stages are added from a service, because the server needs one before it can store a draft. */
const FILTER_FROM = 8;

interface ServicePaletteProps {
  askToLeave: () => Promise<boolean>;
}

/** The services on the left, with the account below them as in the rest of the console. */
export function ServicePalette({ askToLeave }: ServicePaletteProps) {
  const [isOpen, setOpen] = useState(true);
  const hide = useCallback(() => setOpen(false), []);
  return (
    <aside
      aria-label="Services"
      className={cn(
        'flex shrink-0 flex-col overflow-hidden border-r border-line bg-surface transition-[width] duration-200',
        isOpen ? 'w-60' : 'w-12',
      )}
    >
      {isOpen ? (
        // Keeps its width while the panel opens, so that no text wraps on the way.
        <div className="flex min-h-0 w-60 flex-1 animate-appear flex-col">
          <ServiceList onHide={hide} />
        </div>
      ) : (
        <div className="flex-1 p-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Show services"
            onClick={() => setOpen(true)}
          >
            <PanelLeftOpen aria-hidden />
          </Button>
        </div>
      )}
      <div className={cn('flex flex-col border-t border-line p-1.5', !isOpen && 'items-center')}>
        <AccountMenu isCompact={!isOpen} beforeSignOut={askToLeave} />
      </div>
    </aside>
  );
}

/** A project can have hundreds of services, so typing into a stage must not draw them all again. */
const ServiceList = memo(function ServiceList({ onHide }: { onHide: () => void }) {
  const editor = useEditor();
  const services = useProjectServices();
  const [filter, setFilter] = useState('');
  const active = services.data?.filter((service) => service.status === 'ACTIVE') ?? [];
  const text = filter.trim().toLowerCase();
  const shown = active.filter((service) => service.name.toLowerCase().includes(text));
  return (
    <>
      <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 className="flex-1">Add a stage</h2>
        <Button variant="ghost" size="icon" aria-label="Hide services" onClick={onHide}>
          <PanelLeftClose aria-hidden />
        </Button>
      </div>
      <p className="px-4 pb-3 text-xs text-muted">
        Drag a service onto the canvas, or select it to add a stage after the selected one.
      </p>
      {active.length > FILTER_FROM && (
        <SearchInput
          label="Filter services"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="mx-3 mb-3 shrink-0"
        />
      )}
      {services.isPending && <LoadingRows rows={3} />}
      {services.isLoadingError && (
        <p className="px-4 text-xs text-danger">
          Services could not be loaded.{' '}
          <TextButton onClick={() => void services.refetch()}>Try again</TextButton>
        </p>
      )}
      {services.data && active.length === 0 && (
        <p className="px-4 text-xs text-muted">{NO_SERVICE_HINT}</p>
      )}
      {active.length > 0 && shown.length === 0 && (
        <p role="status" className="px-4 pb-2 text-xs text-muted">
          No service has this name.
        </p>
      )}
      <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pt-0.5 pb-3">
        {shown.map((service) => (
          <li key={service.id}>
            <button
              type="button"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(SERVICE_DRAG_TYPE, String(service.id));
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => editor.addForService(service.id)}
              title={service.description ?? undefined}
              className="group flex w-full cursor-grab items-center gap-2 rounded-md border border-line-medium bg-surface py-2 pr-2 pl-3 text-left shadow-raised transition-colors hover:border-line-strong hover:bg-hover active:cursor-grabbing"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{service.name}</span>
                {service.description && (
                  <span className="block truncate text-xs text-muted">{service.description}</span>
                )}
              </span>
              <GripVertical
                className="size-4 shrink-0 text-line-strong group-hover:text-ink"
                aria-hidden
              />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
});
