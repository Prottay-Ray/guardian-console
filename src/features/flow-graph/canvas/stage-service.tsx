import type { Stage } from '@/api/types';
import { Select } from '@/components/ui/select';
import { nameOf } from '../model/stage';
import { useCanvasEditing } from './editing-context';

/** The service on a stage card. Clicking it offers the others. */
export function StageService({ stage, name }: { stage: Stage; name: string }) {
  const editing = useCanvasEditing();
  if (!editing) {
    return <span className="min-w-0 flex-1 truncate">{name}</span>;
  }
  return (
    // The board uses the arrow keys and Delete itself, also when they come from the open list.
    <div
      role="presentation"
      className="nodrag nopan nokey -ml-1 flex min-w-0 flex-1"
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Select
        look="text"
        aria-label={`Service of ${nameOf(stage)}`}
        value={stage.serviceId}
        options={editing.serviceOptions(stage.serviceId)}
        placeholder={name}
        onChange={(serviceId) => editing.onChangeService(stage.stageKey, serviceId)}
      />
    </div>
  );
}
