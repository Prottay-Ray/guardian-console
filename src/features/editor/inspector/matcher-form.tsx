import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import {
  changingSegments,
  describePathProblem,
  examplePath,
  METHODS,
  parseMatcher,
  pathProblem,
  writeMatcher,
  type RequestMatch,
} from '@/features/flow-graph';
import { RequestConditions } from './request-conditions';
import { useFormValue } from './use-form-value';

const EMPTY: RequestMatch = { method: 'POST', path: '', conditions: [] };

/** Nothing was entered yet, so there is nothing to keep. */
const isEmpty = ({ method, path, conditions }: RequestMatch) =>
  method === EMPTY.method && path === '' && conditions.length === 0;

/** What the field understood, so that nobody has to guess what a part such as :id means here. */
function pathHint(path: string): string {
  const changing = [...new Set(changingSegments(path))];
  if (path === '') {
    return 'Use {} for a part that changes';
  }
  return changing.length === 0
    ? 'Only exactly this path fits. Use {} for a part that changes'
    : `Any value fits at ${changing.join(' and ')}, such as ${examplePath(path, '123')}`;
}

interface MatcherFormProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

export function MatcherForm({ value, onChange }: MatcherFormProps) {
  const [match, update] = useFormValue<RequestMatch>({
    value,
    onChange,
    parse: parseMatcher,
    write: (form) => (isEmpty(form) ? '' : writeMatcher(form)),
    empty: EMPTY,
  });
  const methods = METHODS.some((method) => method === match.method)
    ? METHODS
    : [match.method, ...METHODS];
  const problem = isEmpty(match) ? null : pathProblem(match);
  const setPath = (path: string) => update({ ...match, path, storedPath: undefined });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Field label="Method" className="w-26 shrink-0">
          {(control) => (
            <Select
              {...control}
              value={match.method}
              options={methods.map((method) => ({ value: method, label: method }))}
              onChange={(method) => update({ ...match, method })}
            />
          )}
        </Field>
        <Field
          label="Path"
          className="min-w-0 flex-1"
          hint={(!problem || match.path === '') && pathHint(match.path)}
          error={
            problem && (
              <>
                {describePathProblem(problem, match.path)}
                {problem.kind === 'literal' && (
                  <span className="mt-1 block">
                    <Button size="sm" onClick={() => setPath(match.path)}>
                      Let any value fit
                    </Button>
                  </span>
                )}
              </>
            )
          }
        >
          {(control) => (
            <Input
              {...control}
              value={match.path}
              placeholder="/bookings/{}"
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-xs"
              onChange={(event) => setPath(event.target.value.trim())}
            />
          )}
        </Field>
      </div>
      <RequestConditions
        conditions={match.conditions}
        onChange={(conditions) => update({ ...match, conditions })}
      />
    </div>
  );
}
