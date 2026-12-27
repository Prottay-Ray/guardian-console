import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import { COMMENT_LENGTH } from '@/api/limits';
import type { EnforcementMode, Flow, FlowVersion } from '@/api/types';
import { ChipsInput } from '@/components/ui/chips-input';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { Field, Textarea } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { textLink } from '@/components/ui/text-link';
import { audiencesQuery } from '@/features/environments';
import { isWaiting, MODE_EFFECTS, MODE_LABELS } from '@/features/flows';
import { canSkipChecks } from './publish-plan';
import { SettingChangeList } from './setting-change-list';
import type { Publishing } from './use-publish';

const MODES: readonly EnforcementMode[] = ['MONITOR', 'ENFORCE', 'CONTEXT_ONLY'];

interface PublishFormProps {
  flow: Flow;
  publishing: Publishing;
  /** What is known about these choices. It stands right below them, where nobody misses it. */
  children: ReactNode;
}

/** What to publish, where, for whom and in which mode. */
export function PublishForm({ flow, publishing, children }: PublishFormProps) {
  const { input, change, finalized, version, environments, environment, isProtected } = publishing;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Version">
          {(control) => (
            <Select
              {...control}
              value={version?.id}
              options={finalized.map((it) => ({ value: it.id, label: `Version ${it.version}` }))}
              placeholder="Choose a version"
              onChange={(versionId) => change({ versionId: versionId ?? null })}
            />
          )}
        </Field>
        <Field
          label="Environment"
          hint={
            !hasAccess(flow, 'MANAGER') &&
            'Only managers can publish to Production and other protected environments.'
          }
        >
          {(control) => (
            <Select
              {...control}
              value={environment?.id}
              options={environments.map((it) => ({ value: it.id, label: it.name }))}
              placeholder="Choose an environment"
              onChange={(environmentId) => change({ environmentId: environmentId ?? null })}
            />
          )}
        </Field>
      </div>
      {!isProtected && <AudienceFields publishing={publishing} />}
      <ModeFields version={version} mode={publishing.mode} onChange={(mode) => change({ mode })} />
      {children}
      <Field label="Comment (optional)" hint="Shown in the history.">
        {(control) => (
          <Textarea
            {...control}
            maxLength={COMMENT_LENGTH}
            value={input.comment}
            onChange={(event) => change({ comment: event.target.value })}
          />
        )}
      </Field>
      <PlannedChanges flow={flow} publishing={publishing} />
    </>
  );
}

function AudienceFields({ publishing }: { publishing: Publishing }) {
  const { input, change, environment, isForAudiences, audienceProblem } = publishing;
  const known = useQuery({
    ...audiencesQuery(environment?.id ?? 0),
    enabled: environment !== undefined,
  });
  return (
    <div className="flex flex-col gap-2">
      <RadioGroup legend="Applies to">
        <Radio
          name="target"
          label="Whole environment"
          checked={!isForAudiences}
          onChange={() => change({ isForAudiences: false })}
        />
        <Radio
          name="target"
          label="Only some audiences"
          hint="For teams that share this environment. It wins over the setting for the whole environment."
          checked={isForAudiences}
          onChange={() => change({ isForAudiences: true })}
        />
      </RadioGroup>
      {isForAudiences && (
        <Field
          label="Audiences"
          hint="The IDs that the SDK of these teams sends, such as team-a."
          error={audienceProblem}
          className="pl-6"
        >
          {(control) => (
            <ChipsInput
              {...control}
              values={input.audienceIds}
              onChange={(audienceIds) => change({ audienceIds })}
              itemName="audience"
              placeholder="team-a"
              suggestions={known.data ?? []}
            />
          )}
        </Field>
      )}
    </div>
  );
}

interface ModeFieldsProps {
  version: FlowVersion | undefined;
  mode: EnforcementMode;
  onChange: (mode: EnforcementMode) => void;
}

function ModeFields({ version, mode, onChange }: ModeFieldsProps) {
  const isImpossible = (it: EnforcementMode) =>
    it === 'CONTEXT_ONLY' && version !== undefined && !canSkipChecks(version);
  return (
    <RadioGroup legend="Mode">
      {MODES.map((it) => (
        <Radio
          key={it}
          name="mode"
          label={MODE_LABELS[it]}
          hint={
            isImpossible(it)
              ? 'Not possible, because this version passes no context, so it would do nothing.'
              : MODE_EFFECTS[it]
          }
          disabled={isImpossible(it)}
          checked={it === mode}
          onChange={() => onChange(it)}
        />
      ))}
    </RadioGroup>
  );
}

/** What publishing would change, before anyone presses the button. */
export function PlannedChanges({ flow, publishing }: { flow: Flow; publishing: Publishing }) {
  const { replaced, version, changes, environment, isForAudiences, input } = publishing;
  if (!version || !environment || (isForAudiences && input.audienceIds.length === 0)) {
    return null;
  }
  return (
    <section
      aria-label="What changes"
      className="flex flex-col gap-2 rounded-md border border-line p-3"
    >
      <h3>{replaced ? 'What changes' : `New in ${environment.name}`}</h3>
      {changes.length === 0 ? (
        <p className="text-muted">
          {replaced && isWaiting(replaced)
            ? 'Nothing. This is already published there, and waits to start.'
            : 'Nothing. This is already how it runs there.'}
        </p>
      ) : (
        <SettingChangeList changes={changes} />
      )}
      {replaced && replaced.versionId !== version.id && (
        <Link
          to="/flows/$flowId/compare"
          params={{ flowId: flow.id }}
          search={{ from: replaced.versionId, to: version.id }}
          // The dialog keeps what was entered.
          target="_blank"
          className={textLink()}
        >
          Compare version {replaced.version} with version {version.version}
        </Link>
      )}
    </section>
  );
}
