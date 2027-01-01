import { ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { TextButton } from '@/components/ui/text-link';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { withFlow, withoutFlow, withoutProject, withProject, type Reach } from './reach';
import type { ChoosableFlow, FoundGroup, ReachGroup } from './reach-groups';
import type { ReachChoiceState } from './use-reach';

/** So that many open groups of a search stay short. */
const MAX_FLOWS = 8;

interface ReachGroupItemProps extends ReachChoiceState {
  found: FoundGroup;
  startsOpen: boolean;
}

/** A project to choose as a whole, or to open for its single flows. */
export function ReachGroupItem(props: ReachGroupItemProps) {
  const { found, startsOpen, choosable, reach, onChange } = props;
  const { group, flows } = found;
  const [isOpen, setOpen] = useState(startsOpen);
  const hintId = useId();
  const flowsId = useId();
  const isChosen = reach.projectIds.includes(group.id);
  const hint = (
    <p id={hintId} className="text-xs text-muted">
      {hintOf(group, reach)}
    </p>
  );
  return (
    <li>
      <div className="flex items-start gap-1 py-2 pr-3 pl-1">
        <Button
          variant="ghost"
          size="iconSm"
          aria-label={`Flows of ${group.name}`}
          aria-expanded={isOpen}
          aria-controls={isOpen ? flowsId : undefined}
          disabled={group.flows.length === 0}
          onClick={() => setOpen(!isOpen)}
        >
          <ChevronRight className={cn('transition-transform', isOpen && 'rotate-90')} aria-hidden />
        </Button>
        <div className="min-w-0 flex-1 pt-0.5">
          {group.isWhole ? (
            <>
              <Checkbox
                label={<span className="font-medium wrap-anywhere">{group.name}</span>}
                aria-describedby={hintId}
                checked={isChosen}
                onChange={({ target }) =>
                  onChange(
                    target.checked
                      ? withProject(reach, group.id, choosable)
                      : withoutProject(reach, group.id),
                  )
                }
              />
              <div className="pl-6">{hint}</div>
            </>
          ) : (
            <>
              <p className="font-medium wrap-anywhere">{group.name}</p>
              {hint}
            </>
          )}
        </div>
      </div>
      {isOpen && (
        <FlowList
          id={flowsId}
          group={group}
          flows={flows}
          isCovered={isChosen}
          reach={reach}
          onChange={onChange}
        />
      )}
    </li>
  );
}

/** What choosing it means, and what of it is chosen already although it is closed. */
function hintOf({ isWhole, flows }: ReachGroup, { projectIds, flowIds }: Reach): string {
  const [first] = flows;
  const single = flows.filter(({ id }) => flowIds.includes(id)).length;
  if (single > 0 && !(first && projectIds.includes(first.project.id))) {
    return `${single} of ${plural(flows.length, 'flow')} chosen`;
  }
  if (!isWhole) {
    return `${plural(flows.length, 'flow')} that you can open, but not the whole project`;
  }
  return flows.length === 0
    ? 'No flows yet, and all later ones'
    : `${flows.length === 1 ? '1 flow' : `All ${flows.length} flows`}, also later ones`;
}

interface FlowListProps extends Omit<ReachChoiceState, 'choosable'> {
  id: string;
  group: ReachGroup;
  flows: readonly ChoosableFlow[];
  /** The project is chosen, so the agent reaches each of them anyway. */
  isCovered: boolean;
}

function FlowList({ id, group, flows, isCovered, reach, onChange }: FlowListProps) {
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? flows : flows.slice(0, MAX_FLOWS);
  return (
    <div id={id} role="group" aria-label={`Flows of ${group.name}`} className="pr-3 pb-3 pl-13">
      {isCovered && (
        <p className="pb-1.5 text-xs text-muted">
          All of them are included, because you chose the project.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {shown.map((flow) => (
          <Checkbox
            key={flow.id}
            label={<span className="wrap-anywhere">{flow.name}</span>}
            hint={flow.status === 'ARCHIVED' && 'Archived'}
            disabled={isCovered}
            checked={isCovered || reach.flowIds.includes(flow.id)}
            onChange={({ target }) =>
              onChange(target.checked ? withFlow(reach, flow.id) : withoutFlow(reach, flow.id))
            }
          />
        ))}
      </div>
      {shown.length < flows.length && (
        <TextButton className="mt-2 text-xs" onClick={() => setShowsAll(true)}>
          Show {plural(flows.length - shown.length, 'more flow')}
        </TextButton>
      )}
    </div>
  );
}
