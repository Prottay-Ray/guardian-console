import { Field, Input } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import {
  isPathComplete,
  METHODS,
  parseMatcher,
  writeMatcher,
  type RequestMatch,
} from '@/features/flow-graph';
import { RequestConditions } from './request-conditions';
import { useFormValue } from './use-form-value';

const EMPTY: RequestMatch = { method: 'POST', path: '', conditions: [] };

/** Nothing was entered yet, so there is nothing to keep. */
const isEmpty = ({ method, path, conditions }: RequestMatch) =>
  method === EMPTY.method && path === '' && conditions.length === 0;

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
          hint="Use {} for a part that changes"
          error={
            !isEmpty(match) &&
            !isPathComplete(match.path) &&
            (match.path === '' ? 'Enter the path' : 'Start with a slash')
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
              onChange={(event) => update({ ...match, path: event.target.value.trim() })}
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
