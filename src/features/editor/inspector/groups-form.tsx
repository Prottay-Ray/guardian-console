import { Check, Plus, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import {
  matchingStages,
  parseGroups,
  PATH_PATTERN,
  writeGroups,
  type LookupSources,
  type ValueGroup,
} from '@/features/flow-graph';
import { useFormRows } from './use-form-rows';

interface GroupsFormProps {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
  /** Where the values come from: the request for a lookup, the context for an index. */
  variable: 'request' | 'context';
  /** Only for lookups: the groups that earlier stages offer. */
  sources?: LookupSources;
}

function isValue(value: string, variable: string): boolean {
  return PATH_PATTERN.test(value) && value.startsWith(variable);
}

function isComplete(group: ValueGroup, variable: string): boolean {
  return (
    group.name.trim() !== '' &&
    group.values.length > 0 &&
    group.values.every((value) => isValue(value, variable))
  );
}

/** False when the form cannot show every group, or would call one of them incomplete. */
export function groupsFit(source: string, variable: string): boolean {
  return parseGroups(source)?.every((group) => isComplete(group, variable)) ?? false;
}

export function GroupsForm({ value, onChange, disabled, variable, sources }: GroupsFormProps) {
  const { rows, add, change, remove } = useFormRows<ValueGroup>({
    stored: parseGroups(value ?? '') ?? [],
    isComplete: (group) => isComplete(group, variable),
    write: writeGroups,
    onChange: (groups) => onChange(writeGroups(groups) || null),
  });
  const unused =
    sources?.offered.filter((it) => !rows.some((row) => row.draft.name === it.group.name)) ?? [];
  const placeholder = variable === 'request' ? 'request.body.bookingId' : 'context.bookingId';
  return (
    <div className="flex flex-col gap-2">
      {rows.map(({ id, draft: group, stored }, index) => (
        <div key={id} className="flex flex-col gap-1.5 rounded-md border border-line p-2">
          <div className="flex gap-1.5">
            <Input
              aria-label={`Group ${index + 1}, name`}
              value={group.name}
              disabled={disabled}
              placeholder="Group name"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => change(id, { ...group, name: event.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={`Remove group ${index + 1}`}
              onClick={() => remove(id)}
            >
              <X aria-hidden />
            </Button>
          </div>
          {group.values.map((text, at) => (
            <div key={at} className="flex gap-1.5 pl-3">
              <Input
                aria-label={`Group ${index + 1}, value ${at + 1}`}
                aria-invalid={(text !== '' && !isValue(text, variable)) || undefined}
                value={text}
                disabled={disabled}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
                onChange={(event) =>
                  change(id, { ...group, values: group.values.with(at, event.target.value) })
                }
              />
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled || group.values.length === 1}
                aria-label={`Remove value ${at + 1} of group ${index + 1}`}
                onClick={() => change(id, { ...group, values: group.values.toSpliced(at, 1) })}
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="ml-2 self-start"
            disabled={disabled}
            onClick={() => change(id, { ...group, values: [...group.values, ''] })}
          >
            <Plus aria-hidden /> Add a value
          </Button>
          {!isComplete(group, variable) ? (
            <p className="text-xs break-words text-warning">
              It needs a name, and every value must start with {variable}.{' '}
              {stored ? (
                <>
                  Until then this stays in use: <code>{writeGroups([stored])}</code>
                </>
              ) : (
                'Until then this is not used.'
              )}
            </p>
          ) : (
            sources && <Pairing group={group} sources={sources} />
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5">
        {unused.map(({ stageName, group }) => (
          <Button
            key={`${stageName} ${group.name}`}
            size="sm"
            disabled={disabled}
            className="h-auto min-h-7 py-1 text-left whitespace-normal"
            onClick={() => add(suggestLookup(group))}
          >
            <Plus aria-hidden /> Use “{group.name}” from {stageName}
          </Button>
        ))}
        <Button size="sm" disabled={disabled} onClick={() => add({ name: '', values: [''] })}>
          <Plus aria-hidden /> Add a group
        </Button>
      </div>
    </div>
  );
}

/** The request usually calls a value the same as the context does. */
function suggestLookup({ name, values }: ValueGroup): ValueGroup {
  return { name, values: values.map((value) => value.replace(/^context\b/, 'request.body')) };
}

/** A lookup fails silently at runtime when names or value counts differ, so this is shown here. */
function Pairing({ group, sources }: { group: ValueGroup; sources: LookupSources }) {
  const stages = matchingStages(group, sources.offered);
  if (stages.length > 0) {
    return (
      <p className="flex items-start gap-1.5 text-xs text-success">
        <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Matches the index set by {stages.join(' and ')}
      </p>
    );
  }
  const sameName = sources.offered.find((it) => it.group.name === group.name);
  return (
    <p className="flex items-start gap-1.5 text-xs text-warning">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {sameName
        ? `${sameName.stageName} indexes this group with ${sameName.group.values.length} values, so the count has to be the same here`
        : 'No earlier stage indexes a group with this name'}
    </p>
  );
}
