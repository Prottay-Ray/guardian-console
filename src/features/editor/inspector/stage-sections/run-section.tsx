import type { ResolutionPolicy, Stage } from '@/api/types';
import {
  lookupSources,
  nameOf,
  POLICY_LABELS,
  suggestedPolicy,
  usesLookup,
  withIdentifier,
  withPolicy,
} from '@/features/flow-graph';
import { offerUndo } from '../../offer-undo';
import { ExpressionField } from '../expression-field';
import { FieldBlock } from '../field-issues';
import { GroupsForm, groupsFit } from '../groups-form';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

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

export function RunSection({ stage }: { stage: Stage }) {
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
