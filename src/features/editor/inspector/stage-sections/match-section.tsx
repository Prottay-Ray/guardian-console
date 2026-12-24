import { Filter } from 'lucide-react';
import type { Stage } from '@/api/types';
import { parseMatcher, withIdentifier } from '@/features/flow-graph';
import { ExpressionField } from '../expression-field';
import { FieldBlock } from '../field-issues';
import { MatcherForm } from '../matcher-form';
import { Section } from './section';
import { useStageEditing } from './use-stage-editing';

export function MatchSection({ stage }: { stage: Stage }) {
  const { graph, disabled, edit } = useStageEditing(stage);
  const value = stage.identifier?.requestMatcher ?? null;
  const change = (requestMatcher: string | null) =>
    edit((it) => withIdentifier(graph, it, { requestMatcher }), 'requestMatcher');
  return (
    <Section icon={Filter} title="Match the request" hint="Which request belongs to this stage?">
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
