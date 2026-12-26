import { Checkbox } from '@/components/ui/choice';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NumberInput } from '@/components/ui/number-input';
import { Select } from '@/components/ui/select';

import { METHODS } from '@/features/flow-graph';
import type { StepDraft } from './model/steps';
import { NamedTexts } from './named-texts';

interface StepFormProps {
  step: StepDraft;
  onChange: (changes: Partial<StepDraft>) => void;
}

const METHOD_OPTIONS = METHODS.map((method) => ({ value: method, label: method }));

export function RequestForm({ step, onChange }: StepFormProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Select
          aria-label="Method"
          className="w-28 shrink-0"
          value={step.method}
          options={METHOD_OPTIONS}
          placeholder={step.method}
          onChange={(method) => onChange({ method })}
        />
        <div className="min-w-40 flex-1">
          <Input
            aria-label="Path and query"
            className="w-full font-mono text-xs"
            value={step.target}
            onChange={(event) => onChange({ target: event.target.value })}
          />
        </div>
      </div>
      <Field label="Headers" hint="One in each line, such as Accept: application/json.">
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            className="font-mono text-xs"
            value={step.headers}
            onChange={(event) => onChange({ headers: event.target.value })}
          />
        )}
      </Field>
      <Field label="Body">
        {(control) => (
          <Textarea
            {...control}
            rows={5}
            className="font-mono text-xs"
            value={step.body}
            onChange={(event) => onChange({ body: event.target.value })}
          />
        )}
      </Field>
      <Field label="Time since the request before">
        {(control) => (
          <DurationInput
            {...control}
            label="Time since the request before"
            value={step.afterMs}
            onChange={(ms) => onChange({ afterMs: ms ?? 0 })}
          />
        )}
      </Field>
      <Checkbox
        label="Sent by the client of the user"
        hint="Leave it out for a webhook. It comes from another system, which has no run to send, so Guardian has to look it up."
        checked={step.isFromClient}
        onChange={(event) => onChange({ isFromClient: event.target.checked })}
      />
    </div>
  );
}

export function ResponseForm({ step, onChange }: StepFormProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">
        What the application sends back. Without a response check, the stage counts when the status
        is below 400.
      </p>
      <Field label="Status">
        {(control) => (
          <NumberInput
            {...control}
            className="w-28"
            min={100}
            max={599}
            value={step.status}
            onChange={(status) => onChange({ status })}
          />
        )}
      </Field>
      <Field label="Headers of the response">
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            className="font-mono text-xs"
            value={step.responseHeaders}
            onChange={(event) => onChange({ responseHeaders: event.target.value })}
          />
        )}
      </Field>
      <Field label="Body of the response">
        {(control) => (
          <Textarea
            {...control}
            rows={4}
            className="font-mono text-xs"
            value={step.responseBody}
            onChange={(event) => onChange({ responseBody: event.target.value })}
          />
        )}
      </Field>
    </div>
  );
}

export function StoresForm({
  step,
  onChange,
  names,
}: StepFormProps & { names: readonly string[] }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">
        What the code of the application puts into the context at this request. Guardian cannot know
        it, and later checks read it.
      </p>
      <NamedTexts
        label="Values that the application stores"
        entries={step.stores}
        suggestions={names}
        onChange={(stores) => onChange({ stores })}
      />
    </div>
  );
}
