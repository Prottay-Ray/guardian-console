import { useQuery } from '@tanstack/react-query';
import { GripVertical, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { LoadingRows } from '@/components/ui/states';
import { TextButton } from '@/components/ui/text-link';
import { SERVICE_DRAG_TYPE } from '@/features/flow-graph';
import { servicesQuery } from '@/features/services';
import { useEditor } from './editor-context';

/** Stages are added from a service, because the server needs one before it can store a draft. */
const FILTER_FROM = 8;

export function ServicePalette() {
  const editor = useEditor();
  const services = useQuery(servicesQuery);
  const [isOpen, setOpen] = useState(true);
  const [filter, setFilter] = useState('');
  const active = services.data?.filter((service) => service.status === 'ACTIVE') ?? [];
  const text = filter.trim().toLowerCase();
  const shown = active.filter((service) => service.name.toLowerCase().includes(text));
  if (!isOpen) {
    return (
      <aside aria-label="Services" className="border-r border-line bg-surface p-1.5">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Show services"
          onClick={() => setOpen(true)}
        >
          <PanelLeftOpen aria-hidden />
        </Button>
      </aside>
    );
  }
  return (
    <aside
      aria-label="Services"
      className="flex w-56 shrink-0 flex-col border-r border-line bg-surface"
    >
      <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 className="flex-1 font-medium">Add a stage</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Hide services"
          onClick={() => setOpen(false)}
        >
          <PanelLeftClose aria-hidden />
        </Button>
      </div>
      <p className="px-4 pb-3 text-xs text-muted">
        Drag a service onto the canvas, or select it to add a stage after the selected one.
      </p>
      {active.length > FILTER_FROM && (
        <Input
          type="search"
          aria-label="Filter services"
          placeholder="Filter services"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="mx-4 mb-2 w-auto shrink-0"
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
        <p className="px-4 text-xs text-muted">
          There is no active service. An administrator can add one.
        </p>
      )}
      {active.length > 0 && shown.length === 0 && (
        <p role="status" className="px-4 pb-2 text-xs text-muted">
          No service has this name.
        </p>
      )}
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-3">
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
              className="flex w-full cursor-grab items-center gap-1.5 rounded-md px-2 py-1.5 text-left hover:bg-hover"
            >
              <GripVertical className="size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 truncate">{service.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
