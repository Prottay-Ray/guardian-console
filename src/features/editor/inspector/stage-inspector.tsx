import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ContextStoragePolicy, ResolutionPolicy, Stage } from '@/api/types';
import { Button } from '@/components/ui/button';
import { DurationInput } from '@/components/ui/duration-input';
import { Field, Input, NativeSelect } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import {
  hasStorageSettings,
  LIMITS,
  lookupSources,
  nameOf,
  parseComparisons,
  parseMatcher,
  parseResponseCheck,
  POLICY_LABELS,
  repetitionOf,
  setRepetition,
  STORAGE_LABELS,
  suggestedPolicy,
  topologyOf,
  usesLookup,
  validatorOf,
  withIdentifier,
  withoutStorage,
  withPolicy,
  withStorage,
  withValidator,
  writeComparisons,
  writeResponseCheck,
  type ResponseCheck,
} from '@/features/flow-graph';
import { servicesQuery } from '@/features/services';
import { useEditor, useEditorState } from '../editor-context';
import { offerUndo } from '../offer-undo';
import { ComparisonsForm, comparisonsFit } from './comparisons-form';
import { ExpressionField } from './expression-field';
import { FieldBlock } from './field-issues';
import { GroupsForm, groupsFit } from './groups-form';
import { MatcherForm } from './matcher-form';
import { WhitelistField } from './whitelist-field';

/** The four questions a stage answers, in the order Guardian asks them for every request. */
export function StageInspector({ stage }: { stage: Stage }) {
  return (
    <>
      <Basics stage={stage} />
      <MatchSection stage={stage} />
      <RunSection stage={stage} />
      <CheckSection stage={stage} />
      <ContextSection stage={stage} />
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line px-4 py-4">
      <div>
        <h3 className="text-base font-medium">{title}</h3>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function useStageEditing(stage: Stage) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const disabled = useEditorState((state) => state.isReadOnly);
  const edit = (change: (stage: Stage) => Stage, key?: string) =>
    editor.editStage(stage.stageKey, change, key);
  return { editor, graph, disabled, edit };
}

function Basics({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const services = useQuery(servicesQuery).data ?? [];
  const { stageKey } = stage;
  const next = topologyOf(graph)
    .successorsOf(stageKey)
    .filter((key) => key !== stageKey);
  const stageName = (key: string) => {
    const found = graph.stages.find((it) => it.stageKey === key);
    return found ? nameOf(found) : 'Unknown stage';
  };
  const others = graph.stages.filter(
    (it) => it.stageKey !== stageKey && !next.includes(it.stageKey),
  );
  const choices = services.filter(
    (service) => service.status === 'ACTIVE' || service.id === stage.serviceId,
  );
  return (
    <section className="flex flex-col gap-3 px-4 pb-4">
      <FieldBlock stageKey={stageKey} fields={['name']}>
        <Field label="Name">
          {(control) => (
            <Input
              {...control}
              value={stage.name ?? ''}
              maxLength={LIMITS.nameLength}
              disabled={disabled}
              autoComplete="off"
              onChange={(event) =>
                edit((it) => ({ ...it, name: event.target.value || null }), 'name')
              }
            />
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['serviceId']}>
        <Field label="Service">
          {(control) => (
            <NativeSelect
              {...control}
              value={stage.serviceId ?? ''}
              disabled={disabled}
              onChange={(event) =>
                edit((it) => ({ ...it, serviceId: Number(event.target.value) || null }))
              }
            >
              {stage.serviceId === null && <option value="">Choose a service</option>}
              {choices.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                  {service.status === 'INACTIVE' && ' (inactive)'}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['connectors']}>
        <span className="font-medium">Goes to</span>
        {next.length > 0 && (
          <ul className="flex flex-col gap-1">
            {next.map((key) => (
              <li
                key={key}
                className="flex items-center gap-1 rounded-md border border-line pl-2.5"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left hover:underline"
                  onClick={() => editor.goTo(key)}
                >
                  {stageName(key)}
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label={`Disconnect from ${stageName(key)}`}
                  onClick={() => editor.disconnect({ fromStageKey: stageKey, toStageKey: key })}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 ? (
          <Menu
            align="start"
            trigger={
              <Button size="sm" className="self-start" disabled={disabled}>
                <Plus aria-hidden />{' '}
                {next.length > 0 ? 'Add another next stage' : 'Choose the next stage'}
              </Button>
            }
          >
            {others.map((it) => (
              <MenuItem key={it.stageKey} onSelect={() => editor.connect(stageKey, it.stageKey)}>
                {nameOf(it)}
              </MenuItem>
            ))}
          </Menu>
        ) : (
          next.length === 0 && (
            <p className="text-xs text-muted">Add another stage to connect to it.</p>
          )
        )}
      </FieldBlock>
    </section>
  );
}

function MatchSection({ stage }: { stage: Stage }) {
  const { graph, disabled, edit } = useStageEditing(stage);
  const value = stage.identifier?.requestMatcher ?? null;
  const change = (requestMatcher: string | null) =>
    edit((it) => withIdentifier(graph, it, { requestMatcher }), 'requestMatcher');
  return (
    <Section title="Match the request" hint="Which request belongs to this stage?">
      <FieldBlock stageKey={stage.stageKey} fields={['identifier']}>
        <ExpressionField
          kind="requestMatcher"
          stageKey={stage.stageKey}
          field="identifier.requestMatcher"
          label="Request"
          value={value}
          onChange={change}
          fitsForm={(source) => parseMatcher(source) !== null}
          example={'request.method == "POST" && request.path == "/bookings"'}
        >
          <MatcherForm value={value} onChange={change} disabled={disabled} />
        </ExpressionField>
      </FieldBlock>
    </Section>
  );
}

const POLICY_HINTS: Record<ResolutionPolicy, string> = {
  INITIALIZE: 'Every matching request begins its own run. Only the first stage does this.',
  COOKIE_ONLY: 'The browser sends the cookie that the previous stage set.',
  IDENTIFIER_ONLY: 'For requests without the cookie, such as calls from another system.',
  COOKIE_OR_IDENTIFIER: 'Works for browsers and for other systems.',
};

const LATER_POLICIES: readonly ResolutionPolicy[] = [
  'COOKIE_ONLY',
  'IDENTIFIER_ONLY',
  'COOKIE_OR_IDENTIFIER',
];

function RunSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey } = stage;
  const stored = stage.identifier?.resolutionPolicy ?? null;
  const suggestion = suggestedPolicy(graph, stageKey);
  const current = stored ?? suggestion;
  const usual: readonly ResolutionPolicy[] =
    suggestion === 'INITIALIZE' ? ['INITIALIZE'] : LATER_POLICIES;
  const choices = usual.includes(current) ? usual : [current, ...usual];
  const lookup = stage.identifier?.lookupParams ?? null;
  const sources = lookupSources(graph, stageKey);
  const changeLookup = (lookupParams: string | null) =>
    edit((it) => withIdentifier(graph, it, { lookupParams }), 'lookupParams');
  const changePolicy = (policy: ResolutionPolicy) => {
    edit((it) => withPolicy(graph, it, policy));
    if (lookup !== null && !usesLookup(policy)) {
      offerUndo(
        editor,
        'The lookup values were removed, because this stage no longer looks up its run',
      );
    }
  };
  return (
    <Section title="Find the run" hint="Which run does the request continue?">
      <FieldBlock stageKey={stageKey} fields={['identifier.resolutionPolicy']}>
        <fieldset className="flex flex-col gap-2" disabled={disabled}>
          <legend className="sr-only">Find the run</legend>
          {choices.map((policy) => (
            <label key={policy} className="flex items-start gap-2">
              <input
                type="radio"
                name={`policy-${stageKey}`}
                checked={policy === current}
                onChange={() => changePolicy(policy)}
                className="mt-0.5 size-4 shrink-0 accent-accent"
              />
              <span>
                {POLICY_LABELS[policy]}
                <span className="block text-xs text-muted">
                  {POLICY_HINTS[policy]} <code className="font-mono">{policy}</code>
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      </FieldBlock>
      {(usesLookup(current) || lookup !== null) && (
        <ExpressionField
          kind="lookupParams"
          stageKey={stageKey}
          field="identifier.lookupParams"
          label="Look up by"
          hint="A run is found when all values of one group equal what an earlier stage indexed."
          value={lookup}
          onChange={changeLookup}
          fitsForm={(source) => groupsFit(source, 'request')}
          example={'{"booking": [request.body.bookingId]}'}
        >
          <GroupsForm
            value={lookup}
            onChange={changeLookup}
            disabled={disabled}
            variable="request"
            sources={sources}
          />
          {sources.withoutIndex.map((source) => (
            <p key={source.stageKey} className="text-xs text-muted">
              {nameOf(source)} does not make its runs findable yet.{' '}
              <button
                type="button"
                className="underline"
                onClick={() =>
                  editor.goTo(
                    source.stageKey,
                    source.contextStoragePolicy === 'SERVER'
                      ? 'identifier.indexParams'
                      : 'contextStoragePolicy',
                  )
                }
              >
                Set it up
              </button>
            </p>
          ))}
        </ExpressionField>
      )}
    </Section>
  );
}

function CheckSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey } = stage;
  const role = topologyOf(graph).roleOf(stageKey);
  const validator = validatorOf(stage);
  const isStart = role === 'start';
  const hasDelays = validator.delayMinMs > 0 || validator.delayMaxMs !== null;
  return (
    <Section title="Check it" hint="Is the request allowed now?">
      {isStart && !hasDelays ? (
        <p className="text-xs text-muted">
          Time limits count from the previous stage, so the first stage has none.
        </p>
      ) : (
        <>
          <FieldBlock stageKey={stageKey} fields={['validator.delayMinMs']}>
            <Field label="Earliest after the previous stage">
              {(control) => (
                <DurationInput
                  {...control}
                  label="Earliest"
                  value={validator.delayMinMs === 0 ? null : validator.delayMinMs}
                  placeholder="At once"
                  disabled={disabled}
                  onChange={(ms) =>
                    edit((it) => withValidator(it, { delayMinMs: ms ?? 0 }), 'delayMinMs')
                  }
                />
              )}
            </Field>
          </FieldBlock>
          <FieldBlock stageKey={stageKey} fields={['validator.delayMaxMs']}>
            <Field label="Latest after the previous stage">
              {(control) => (
                <DurationInput
                  {...control}
                  label="Latest"
                  value={validator.delayMaxMs}
                  placeholder="No limit"
                  disabled={disabled}
                  onChange={(ms) =>
                    edit((it) => withValidator(it, { delayMaxMs: ms }), 'delayMaxMs')
                  }
                />
              )}
            </Field>
          </FieldBlock>
        </>
      )}
      <Repetition key={stageKey} stage={stage} canRepeat={role === 'middle'} />
      <RequestCheck
        stageKey={stageKey}
        value={validator.requestValidator}
        disabled={disabled}
        onChange={(requestValidator) =>
          editor.editStage(
            stageKey,
            (it) => withValidator(it, { requestValidator }),
            'requestValidator',
          )
        }
      />
      <ResponseCheckField
        stageKey={stageKey}
        value={validator.responseValidator}
        disabled={disabled}
        onChange={(responseValidator) =>
          editor.editStage(
            stageKey,
            (it) => withValidator(it, { responseValidator }),
            'responseValidator',
          )
        }
      />
    </Section>
  );
}

function Repetition({ stage, canRepeat }: { stage: Stage; canRepeat: boolean }) {
  const { editor, graph, disabled } = useStageEditing(stage);
  const { stageKey } = stage;
  const repeats = topologyOf(graph).repeats(stageKey);
  const { min, max } = repetitionOf(stage);
  const change = (next: { min: number; max: number | null } | null, key?: string) =>
    editor.edit((current) => setRepetition(current, stageKey, next), {
      key: key && `${stageKey} ${key}`,
    });
  const label = `repeat-${stageKey}`;
  return (
    <FieldBlock stageKey={stageKey} fields={['validator.repeatMin', 'validator.repeatMax']}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <span id={label} className="font-medium">
            Can repeat
          </span>
          <p className="text-xs text-muted">
            {canRepeat || repeats
              ? 'The same request may come several times in a row.'
              : 'Only a stage between two others can repeat.'}
          </p>
        </div>
        <Switch
          aria-labelledby={label}
          checked={repeats}
          disabled={disabled || (!canRepeat && !repeats)}
          onCheckedChange={(on) => change(on ? { min: 1, max: 3 } : null)}
        />
      </div>
      {repeats && (
        <div className="flex gap-2">
          <Field label="At least" className="flex-1">
            {(control) => (
              <CountInput
                {...control}
                value={min}
                disabled={disabled}
                onChange={(next) => next !== null && change({ min: next, max }, 'repeatMin')}
              />
            )}
          </Field>
          <div data-field="validator.repeatMax" className="flex-1">
            <Field label="At most">
              {(control) => (
                <CountInput
                  {...control}
                  value={max}
                  placeholder="No limit"
                  disabled={disabled}
                  onChange={(next) => change({ min, max: next }, 'repeatMax')}
                />
              )}
            </Field>
          </div>
        </div>
      )}
    </FieldBlock>
  );
}

interface CountInputProps {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  disabled: boolean;
}

/** Shows what is typed, and goes back to the stored number when the text is left unusable. */
function CountInput({ value, onChange, ...props }: CountInputProps) {
  const [text, setText] = useState<string | null>(null);
  return (
    <Input
      {...props}
      type="number"
      min={1}
      step={1}
      inputMode="numeric"
      value={text ?? value ?? ''}
      onBlur={() => setText(null)}
      onChange={(event) => {
        const next = Math.trunc(event.target.valueAsNumber);
        setText(event.target.value);
        if (event.target.value === '' || next >= 1) {
          onChange(Number.isNaN(next) ? null : next);
        }
      }}
    />
  );
}

interface CheckFieldProps {
  stageKey: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled: boolean;
}

function RequestCheck({ stageKey, value, onChange, disabled }: CheckFieldProps) {
  return (
    <ExpressionField
      kind="requestValidator"
      stageKey={stageKey}
      field="validator.requestValidator"
      label="Request check"
      hint="All conditions must be true before the request is handled."
      value={value}
      onChange={onChange}
      fitsForm={(source) => comparisonsFit(parseComparisons(source), 'requestValidator')}
      example="request.body.amount == context.amount"
    >
      <ComparisonsForm
        kind="requestValidator"
        comparisons={parseComparisons(value ?? '') ?? []}
        onChange={(comparisons) => onChange(writeComparisons(comparisons) || null)}
        disabled={disabled}
      />
    </ExpressionField>
  );
}

const NO_CHECK: ResponseCheck = { requiresSuccess: false, comparisons: [] };

function ResponseCheckField({ stageKey, value, onChange, disabled }: CheckFieldProps) {
  const check = parseResponseCheck(value ?? '') ?? NO_CHECK;
  const update = (changes: Partial<ResponseCheck>) =>
    onChange(writeResponseCheck({ ...check, ...changes }) || null);
  return (
    <ExpressionField
      kind="responseValidator"
      stageKey={stageKey}
      field="validator.responseValidator"
      label="Response check"
      hint="The run only moves on when this is true. It cannot undo what the service has done."
      value={value}
      onChange={onChange}
      fitsForm={(source) =>
        comparisonsFit(parseResponseCheck(source)?.comparisons ?? null, 'responseValidator')
      }
      example='response.body.status == "CONFIRMED"'
    >
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={check.requiresSuccess}
          disabled={disabled}
          onChange={(event) => update({ requiresSuccess: event.target.checked })}
          className="size-4 accent-accent"
        />
        The status is 2xx
      </label>
      <ComparisonsForm
        kind="responseValidator"
        comparisons={check.comparisons}
        onChange={(comparisons) => update({ comparisons })}
        disabled={disabled}
      />
    </ExpressionField>
  );
}

function ContextSection({ stage }: { stage: Stage }) {
  const { editor, graph, disabled, edit } = useStageEditing(stage);
  const { stageKey, contextStoragePolicy: storage } = stage;
  const index = stage.identifier?.indexParams ?? null;
  if (topologyOf(graph).roleOf(stageKey) === 'end') {
    return (
      <Section
        title="Carry context forward"
        hint="The run ends here, so nothing is kept. Add a next stage to carry context to it."
      >
        <FieldBlock
          stageKey={stageKey}
          fields={['contextStoragePolicy', 'ttlMs', 'contextWhitelist', 'identifier.indexParams']}
        >
          {hasStorageSettings(stage) && (
            <Notice
              tone="warning"
              action={
                <Button
                  size="sm"
                  disabled={disabled}
                  onClick={() => edit((it) => withoutStorage(graph, it))}
                >
                  Clear storage settings
                </Button>
              }
            >
              This stage still has storage settings from before. Clear them, or connect it to a next
              stage.
            </Notice>
          )}
        </FieldBlock>
      </Section>
    );
  }
  const changeStorage = (policy: ContextStoragePolicy) => {
    edit((it) => withStorage(graph, it, policy));
    if (policy === 'CLIENT' && index !== null) {
      offerUndo(editor, 'The index was removed, because a run in a cookie cannot be looked up');
    }
  };
  const changeIndex = (indexParams: string | null) =>
    edit((it) => withIdentifier(graph, it, { indexParams }), 'indexParams');
  return (
    <Section title="Carry context forward" hint="What does the next stage get, and for how long?">
      <FieldBlock stageKey={stageKey} fields={['contextStoragePolicy']}>
        <span className="font-medium">Keep it in</span>
        <Segmented
          label="Keep context in"
          value={storage}
          disabled={disabled}
          options={[
            { value: 'CLIENT', label: STORAGE_LABELS.CLIENT },
            { value: 'SERVER', label: STORAGE_LABELS.SERVER },
          ]}
          onChange={changeStorage}
        />
        <p className="text-xs text-muted">
          {storage === 'SERVER'
            ? 'Stays in your systems, and later stages can look up the run.'
            : 'The browser carries it, so nothing has to be stored.'}
        </p>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['ttlMs']}>
        <Field
          label="Keep it for"
          hint="The run expires if the next stage does not follow in time."
        >
          {(control) => (
            <DurationInput
              {...control}
              label="Keep it for"
              value={stage.ttlMs}
              placeholder="For example 15"
              disabled={disabled}
              onChange={(ttlMs) => edit((it) => ({ ...it, ttlMs }), 'ttlMs')}
            />
          )}
        </Field>
      </FieldBlock>
      <FieldBlock stageKey={stageKey} fields={['contextWhitelist']}>
        <WhitelistField
          value={stage.contextWhitelist}
          disabled={disabled}
          onChange={(contextWhitelist) =>
            edit((it) => ({ ...it, contextWhitelist }), 'contextWhitelist')
          }
        />
      </FieldBlock>
      {(storage === 'SERVER' || index !== null) && (
        <ExpressionField
          kind="indexParams"
          stageKey={stageKey}
          field="identifier.indexParams"
          label="Make the run findable by"
          hint="Later stages can look up the run with these values."
          value={index}
          onChange={changeIndex}
          fitsForm={(source) => groupsFit(source, 'context')}
          example={'{"booking": [context.bookingId]}'}
        >
          <GroupsForm value={index} onChange={changeIndex} disabled={disabled} variable="context" />
        </ExpressionField>
      )}
    </Section>
  );
}
