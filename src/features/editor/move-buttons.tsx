import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEditor } from './editor-context';

const STEP = 40;

const DIRECTIONS = [
  { label: 'Move left', Icon: ArrowLeft, x: -STEP, y: 0 },
  { label: 'Move up', Icon: ArrowUp, x: 0, y: -STEP },
  { label: 'Move down', Icon: ArrowDown, x: 0, y: STEP },
  { label: 'Move right', Icon: ArrowRight, x: STEP, y: 0 },
] as const;

/** Moves the selected stages, for people who cannot drag them. */
export function MoveButtons() {
  const editor = useEditor();
  const move = (x: number, y: number) => {
    const { graph, selection } = editor.store.getState();
    const stages = graph.stages.filter((it) => selection.stageKeys.includes(it.stageKey));
    const places = stages.map(
      (it) => [it.stageKey, { x: it.positionX + x, y: it.positionY + y }] as const,
    );
    editor.move(new Map(places), false);
  };
  return (
    <div
      role="group"
      aria-label="Move the selected stages"
      className="absolute bottom-3 left-3 z-10 flex rounded-md border border-line-medium bg-surface shadow-raised"
    >
      {DIRECTIONS.map(({ label, Icon, x, y }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          className="h-7.5"
          onClick={() => move(x, y)}
        >
          <Icon aria-hidden />
        </Button>
      ))}
    </div>
  );
}
