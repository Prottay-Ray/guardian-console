import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { nameOf } from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { titleOf } from './model/steps';
import { START, type TryOut } from './use-try-out';
import { lookOf, shortOutcome, stageIn } from './words';

/** The requests in their order, each with what happens to it. */
export function StepList({ tryOut }: { tryOut: TryOut }) {
  const { attempt, results, selectedId, select, remove, target } = tryOut;
  const start = attempt.startAfter && stageIn(target.graph, attempt.startAfter.stageKey);
  return (
    <ol aria-label="Requests" className="flex flex-col gap-0.5">
      {attempt.startAfter && (
        <Row isSelected={selectedId === START} onSelect={() => select(START)}>
          <span className="block">Begins after {start ? nameOf(start) : 'a deleted stage'}</span>
          <span className="block text-xs text-muted">with a context that you write</span>
        </Row>
      )}
      {attempt.steps.map((step, index) => {
        const result = results.get(step.id);
        const look = result && lookOf(result);
        const title = titleOf(step);
        return (
          <Row
            key={step.id}
            isSelected={selectedId === step.id}
            onSelect={() => select(step.id)}
            action={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove request ${index + 1}, ${title}`}
                onClick={() => remove(step.id)}
              >
                <Trash2 aria-hidden />
              </Button>
            }
          >
            <span className="flex min-w-0 gap-1.5">
              <span className="text-muted">{index + 1}</span>
              <span className="min-w-0 font-mono text-xs leading-5 wrap-anywhere">{title}</span>
            </span>
            {step.afterMs > 0 && (
              <span className="block text-xs text-muted">after {formatDuration(step.afterMs)}</span>
            )}
            {!step.sendsCookie && (
              <span className="block text-xs text-muted">
                from another system, without the cookie
              </span>
            )}
            {result && look && (
              <span className="flex min-w-0 items-start gap-1 text-xs">
                <look.Icon className={cn('mt-px size-3.5 shrink-0', look.color)} aria-hidden />
                <span className="min-w-0 wrap-anywhere">{shortOutcome(result, target.graph)}</span>
              </span>
            )}
          </Row>
        );
      })}
    </ol>
  );
}

interface RowProps {
  isSelected: boolean;
  onSelect: () => void;
  action?: ReactNode;
  children: ReactNode;
}

function Row({ isSelected, onSelect, action, children }: RowProps) {
  return (
    <li
      className={cn(
        'flex items-start gap-1 rounded-md',
        isSelected ? 'bg-accent-soft' : 'hover:bg-hover',
      )}
    >
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md px-2 py-1.5 text-left"
      >
        {children}
      </button>
      {action}
    </li>
  );
}
