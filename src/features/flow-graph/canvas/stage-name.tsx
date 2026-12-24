import { useRef, useState } from 'react';
import type { Stage } from '@/api/types';
import { Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { LIMITS, nameOf } from '../model/stage';

interface StageNameProps {
  stage: Stage;
  /** Left out while the name cannot be changed here. */
  onRename: ((name: string) => void) | undefined;
}

/** The name on a stage card. On the selected stage it can be clicked to change it. */
export function StageName({ stage, onRename }: StageNameProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const isDone = useRef(false);
  const name = nameOf(stage);
  const look = cn('min-w-0 truncate text-left font-semibold text-ink', !stage.name && 'text-muted');

  if (!onRename) {
    return <span className={cn(look, 'flex-1')}>{name}</span>;
  }
  if (draft === null) {
    return (
      <span className="flex min-w-0 flex-1">
        <button
          type="button"
          aria-label={`Rename ${name}`}
          title="Rename"
          onClick={(event) => {
            // With these keys a click changes the selection.
            if (!event.shiftKey && !event.metaKey && !event.ctrlKey) {
              isDone.current = false;
              setDraft(stage.name ?? '');
            }
          }}
          className={cn(
            look,
            'cursor-text rounded ring-line-strong transition-shadow hover:ring-1',
          )}
        >
          {name}
        </button>
      </span>
    );
  }

  const finish = (element: HTMLElement, next: string | null) => {
    if (isDone.current) {
      return;
    }
    // Removing the field also blurs it, which must not save a second time.
    isDone.current = true;
    const text = next?.trim();
    if (text && text !== stage.name) {
      onRename(text);
    }
    setDraft(null);
    if (document.activeElement === element) {
      element.closest<HTMLElement>('.react-flow__node')?.focus();
    }
  };
  return (
    <Input
      ref={(input) => {
        if (input && document.activeElement !== input) {
          input.focus();
          input.select();
        }
      }}
      canCopy={false}
      aria-label="Stage name"
      value={draft}
      maxLength={LIMITS.nameLength}
      autoComplete="off"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={(event) => finish(event.currentTarget, draft)}
      onKeyDown={(event) => {
        // The board has its own use for the arrow keys and for Escape.
        event.stopPropagation();
        if (event.key === 'Enter') {
          finish(event.currentTarget, draft);
        } else if (event.key === 'Escape') {
          finish(event.currentTarget, null);
        }
      }}
      className="nodrag nopan -ml-1.5 h-6 min-w-0 flex-1 px-1.5 font-semibold"
    />
  );
}
