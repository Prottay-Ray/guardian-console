import { useId } from 'react';
import { Radio, RadioGroup } from '@/components/ui/choice';
import { ReachPicker } from './reach-picker';
import type { ReachChoiceState } from './use-reach';

/** What an agent can reach. The narrow choice comes first. */
export function ReachChoice({ choosable, reach, onChange }: ReachChoiceState) {
  const name = useId();
  return (
    <RadioGroup legend="What it can reach">
      <Radio
        name={name}
        label="Only what I choose"
        checked={!reach.allFlows}
        onChange={() => onChange({ ...reach, allFlows: false })}
      />
      {!reach.allFlows && <ReachPicker choosable={choosable} reach={reach} onChange={onChange} />}
      <Radio
        name={name}
        label="All my flows, also later ones"
        hint="Every project and flow that you can reach now, and every one that you get access to while the token works."
        checked={reach.allFlows}
        onChange={() => onChange({ ...reach, allFlows: true })}
      />
    </RadioGroup>
  );
}
