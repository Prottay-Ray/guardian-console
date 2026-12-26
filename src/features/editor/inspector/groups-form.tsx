import { Check, Plus, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { SuggestInput } from '@/components/ui/suggest-input';
import {
  isGroupComplete,
  isGroupValue,
  matchingStages,
  parseGroups,
  PATH_PART,
  withoutText,
  writeGroups,
  type LookupSources,
  type ValueGroup,
} from '@/features/flow-graph';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { ROW_STYLES, UnfinishedText } from './unfinished-row';
import { useFormRows } from './use-form-rows';

interface GroupsFormProps {
  value: string | null;
  onChange: (value: string | null) => void;
  /** Where the values come from: the request for a lookup, the context for an index. */
  variable: 'request' | 'context';
  /** Only for lookups: the groups that earlier stages offer. */
  sources?: LookupSources;
  suggestions?: readonly string[];
}

export function GroupsForm({
  value,
  onChange,
  variable,
  sources,
  suggestions = [],
}: GroupsFormProps) {
  const { form, rows, add, change, remove } = useFormRows<ValueGroup>({
    stored: parseGroups(value ?? '') ?? [],
    write: writeGroups,
    onChange: (groups) => onChange(writeGroups(groups) || null),
  });
  const unused =
    sources?.offered.filter((it) => !rows.some((row) => row.value.name === it.group.name)) ?? [];
  const placeholder = variable === 'request' ? 'request.body.bookingId' : 'context.bookingId';
  return (
    <div ref={form} className="flex flex-col gap-2">
      {rows.map(({ id, value: group }, index) => (
        <div key={id} data-row={id} className={cn(ROW_STYLES, 'flex flex-col gap-1.5')}>
          <div className="flex gap-1.5">
            <Input
              aria-label={`Group ${index + 1}, name`}
              aria-invalid={group.name.trim() === '' || undefined}
              value={group.name}
              placeholder="Name, such as payment"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => change(id, { ...group, name: event.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove group ${index + 1}`}
              onClick={() => remove(id)}
            >
              <X aria-hidden />
            </Button>
          </div>
          {group.values.map((text, at) => (
            <div key={at} className="flex gap-1.5 pl-3">
              <SuggestInput
                suggestions={suggestions}
                aria-label={`Group ${index + 1}, value ${at + 1}`}
                aria-invalid={!isGroupValue(text, variable) || undefined}
                value={text}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
                onChange={(text) => change(id, { ...group, values: group.values.with(at, text) })}
              />
              <Button
                variant="ghost"
                size="icon"
                disabled={group.values.length === 1}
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
            onClick={() => change(id, { ...group, values: [...group.values, ''] })}
          >
            <Plus aria-hidden /> Add a value
          </Button>
          {!isGroupComplete(group, variable) ? (
            <UnfinishedText>
              It needs a name, and every value must start with {variable}.
            </UnfinishedText>
          ) : (
            sources && <Pairing group={group} sources={sources} />
          )}
          {group.values.some((it) => PATH_PART.test(it)) && (
            <p className="text-xs text-muted">
              A part of the path is a text, and the text 7 never finds the number 7. If the service
              keeps a number, make the run findable by a text, such as{' '}
              <code className="font-mono">string(context.tripId)</code>.
            </p>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5">
        {unused.map(({ stageName, group }) => (
          <Button
            key={`${stageName} ${group.name}`}
            size="sm"
            className="h-auto min-h-7 py-1 text-left whitespace-normal"
            onClick={() => add(suggestLookup(group))}
          >
            <Plus aria-hidden /> Use “{group.name}” from {stageName}
          </Button>
        ))}
        <Button size="sm" onClick={() => add({ name: '', values: [''] })}>
          <Plus aria-hidden /> Add a group
        </Button>
      </div>
    </div>
  );
}

/** The request usually calls a value the same as the context does. */
function suggestLookup({ name, values }: ValueGroup): ValueGroup {
  return {
    name,
    values: values.map((value) => withoutText(value).replace(/^context\b/, 'request.body')),
  };
}

/** A lookup fails silently at runtime when names or value counts differ, so this is shown here. */
function Pairing({ group, sources }: { group: ValueGroup; sources: LookupSources }) {
  const stages = matchingStages(group, sources.offered);
  if (stages.length > 0) {
    return (
      <p className="flex items-start gap-1.5 text-xs text-success">
        <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Finds the runs that {stages.join(' and ')} made findable
      </p>
    );
  }
  const sameName = sources.offered.find((it) => it.group.name === group.name);
  return (
    <p className="flex items-start gap-1.5 text-xs text-warning">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {sameName
        ? `${sameName.stageName} has ${plural(sameName.group.values.length, 'value')} in this group, so it needs as many here`
        : 'No earlier stage makes its runs findable by a group with this name'}
    </p>
  );
}
