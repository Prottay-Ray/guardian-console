import { Search } from 'lucide-react';
import type { ResolutionPolicy, Stage } from '@/api/types';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { TextButton } from '@/components/ui/text-link';
import {
  lookupSources,
  nameOf,
  parseGroups,
  POLICY_LABELS,
  suggestedPolicy,
  usesLookup,
  withIdentifier,
  withPolicy,
} from '@/features/flow-graph';
import { offerUndo } from '../../offer-undo';
import { ExpressionField } from '../expression-field';
import { FieldBlock } from '../field-issues';
import { GroupsForm } from '../groups-form';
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
  const { editor, graph, edit } = useStageEditing(stage);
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
    if (withPolicy(graph, stage, policy).storagePolicy !== stage.storagePolicy) {
      offerUndo(
        editor,
        'The run is now kept in Redis after this stage, because it cannot be in a cookie after a lookup',
      );
    }
    if (lookup !== null && !usesLookup(policy)) {
      offerUndo(
        editor,
        'The lookup values were removed, because this stage no longer looks up its run',
      );
    }
  };
  return (
    <Section
      icon={Search}
      title="Find the run"
      hint="A run is one user's way through the flow. Which one does the request continue?"
    >
      <FieldBlock stageKey={stageKey} fields={['identifier.resolutionPolicy']}>
        <RadioGroup legend="Find the run" hideLegend>
          {choices.map((policy) => (
            <Radio
              key={policy}
              name={`policy-${stageKey}`}
              label={POLICY_LABELS[policy]}
              hint={
                <>
                  {POLICY_HINTS[policy]} <code className="font-mono">{policy}</code>
                </>
              }
              checked={policy === current}
              onChange={() => changePolicy(policy)}
            />
          ))}
        </RadioGroup>
      </FieldBlock>
      {(usesLookup(current) || lookup !== null) && (
        <ExpressionField
          kind="lookupParams"
          stageKey={stageKey}
          field="identifier.lookupParams"
          label="Look up by"
          hint="Say which values of this request lead to the run, such as a payment ID. The run is found when all values of a group equal those that an earlier stage kept under the same name."
          value={lookup}
          onChange={changeLookup}
          fitsForm={(source) => parseGroups(source) !== null}
          example={'{"booking": [request.body.bookingId]}'}
        >
          <GroupsForm value={lookup} onChange={changeLookup} variable="request" sources={sources} />
          {sources.withoutIndex.map((source) => (
            <p key={source.stageKey} className="text-xs text-muted">
              {nameOf(source)} does not make its runs findable yet.{' '}
              <TextButton
                onClick={() =>
                  editor.goTo(
                    source.stageKey,
                    source.storagePolicy === 'SERVER' ? 'identifier.indexParams' : 'storagePolicy',
                  )
                }
              >
                Set it up
              </TextButton>
            </p>
          ))}
        </ExpressionField>
      )}
    </Section>
  );
}
