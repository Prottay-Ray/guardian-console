import { Field, Input, NativeSelect } from '@/components/ui/field';
import { METHODS, parseMatcher, writeMatcher, type RequestMatch } from '@/features/flow-graph';
import { useFormValue } from './use-form-value';

const EMPTY: RequestMatch = { method: 'POST', path: '' };

interface MatcherFormProps {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
}

export function MatcherForm({ value, onChange, disabled }: MatcherFormProps) {
  const [match, update] = useFormValue<RequestMatch>({
    value,
    onChange,
    parse: parseMatcher,
    write: (form) => (form.path === '' ? '' : writeMatcher(form)),
    empty: EMPTY,
  });
  const methods = METHODS.some((method) => method === match.method)
    ? METHODS
    : [match.method, ...METHODS];
  return (
    <div className="flex gap-2">
      <Field label="Method" className="w-26 shrink-0">
        {(control) => (
          <NativeSelect
            {...control}
            value={match.method}
            disabled={disabled}
            onChange={(event) => update({ ...match, method: event.target.value })}
          >
            {methods.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <Field
        label="Path"
        className="min-w-0 flex-1"
        hint="Use {id} for a part that changes"
        error={match.path !== '' && !match.path.startsWith('/') && 'Start with a slash'}
      >
        {(control) => (
          <Input
            {...control}
            value={match.path}
            disabled={disabled}
            placeholder="/bookings/{id}"
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(event) => update({ ...match, path: event.target.value.trim() })}
          />
        )}
      </Field>
    </div>
  );
}
