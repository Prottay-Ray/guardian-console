import { Check, CircleHelp, Minus, TriangleAlert, X } from 'lucide-react';
import type { TryEvaluation, TryRead, TryTruth } from '@/api/types';
import { ExpressionText } from '@/features/flow-graph';
import { known } from '@/lib/known';

const LOOKS: Record<TryTruth, { Icon: typeof Check; color: string; label: string }> = {
  TRUE: { Icon: Check, color: 'text-success', label: 'True:' },
  FALSE: { Icon: X, color: 'text-danger', label: 'Not true:' },
  ERROR: { Icon: TriangleAlert, color: 'text-danger', label: 'Could not be read:' },
  NOT_NEEDED: { Icon: Minus, color: 'text-muted', label: 'Not looked at:' },
};
const UNKNOWN_LOOK = { Icon: CircleHelp, color: 'text-muted', label: 'Unknown:' };

/** The conditions of an expression, with the values that decided about those that failed. */
export function Evaluation({ source, evaluation }: { source: string; evaluation: TryEvaluation }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {evaluation.parts.map(({ start, end, result, reads, mixesTextAndNumber }) => {
        const { Icon, color, label } = known(LOOKS, result) ?? UNKNOWN_LOOK;
        return (
          <li key={start} className="flex items-start gap-2">
            <Icon className={`mt-0.5 size-4 shrink-0 ${color}`} aria-label={label} />
            <div className="min-w-0">
              <code className="font-mono text-xs">
                <ExpressionText source={source.slice(start, end)} />
              </code>
              {(result === 'FALSE' || result === 'ERROR' || mixesTextAndNumber) && (
                <Reads reads={reads} />
              )}
              {mixesTextAndNumber && (
                <p className="mt-0.5 text-xs">
                  One is a text and the other one a number. Write{' '}
                  <code className="font-mono">string(…)</code> around the number.
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Reads({ reads }: { reads: TryRead[] }) {
  return (
    <ul className="mt-0.5 font-mono text-xs wrap-anywhere text-muted">
      {reads.map((read) => (
        <li key={read.name}>
          {read.name} is{' '}
          {read.missing ? <b className="font-medium text-ink">missing</b> : showRead(read)}
        </li>
      ))}
    </ul>
  );
}

/** The server only sends the beginning of a long text, and nothing of a long list or object. */
function showRead({ value, shortened }: TryRead): string {
  if (!shortened) {
    return showValue(value);
  }
  return typeof value === 'string'
    ? `a long text that begins with ${showValue(value)}`
    : 'a long list or object';
}

/** As in an expression, so that the text "5" and the number 5 look different. */
export function showValue(value: unknown): string {
  return JSON.stringify(value);
}
