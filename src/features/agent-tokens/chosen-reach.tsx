import { X } from 'lucide-react';
import { useRef, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { plural } from '@/lib/format';
import { withoutFlow, withoutProject, type Reach } from './reach';
import type { ReachGroup } from './reach-groups';

interface ChosenReachProps {
  ref: Ref<HTMLDivElement>;
  groups: readonly ReachGroup[];
  reach: Reach;
  onChange: (reach: Reach) => void;
}

interface Chosen {
  key: string;
  name: string;
  hint: string;
  without: Reach;
}

/** Everything that was chosen, also what a search or a closed project hides. */
export function ChosenReach({ ref, groups, reach, onChange }: ChosenReachProps) {
  const title = useRef<HTMLParagraphElement>(null);
  const chosen = chosenIn(groups, reach);
  return (
    <div
      ref={ref}
      role="group"
      tabIndex={-1}
      aria-label="What you chose"
      className="flex min-w-0 flex-col rounded-md bg-hover px-3 py-2"
    >
      <p ref={title} tabIndex={-1} role="status" className="text-xs font-medium text-muted">
        {chosenText(reach)}
      </p>
      {chosen.length > 0 && (
        <ul className="-mr-2 flex max-h-40 flex-col overflow-y-auto @xl:max-h-72">
          {chosen.map(({ key, name, hint, without }) => (
            <li key={key} className="flex items-start gap-1 py-1">
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere">{name}</p>
                <p className="text-xs wrap-anywhere text-muted">{hint}</p>
              </div>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label={`Remove ${name}`}
                onClick={() => {
                  onChange(without);
                  // The button is gone now, and the keyboard would start at the top of the page.
                  title.current?.focus();
                }}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const chosenIn = (groups: readonly ReachGroup[], reach: Reach): Chosen[] =>
  groups.flatMap(({ id: projectId, name: project, flows }) => [
    ...(reach.projectIds.includes(projectId)
      ? [
          {
            key: `project ${projectId}`,
            name: project,
            hint: 'All flows, also later ones',
            without: withoutProject(reach, projectId),
          },
        ]
      : []),
    ...flows
      .filter(({ id }) => reach.flowIds.includes(id))
      .map(({ id, name }) => ({
        key: `flow ${id}`,
        name,
        hint: `Single flow in ${project}`,
        without: withoutFlow(reach, id),
      })),
  ]);

function chosenText({ projectIds, flowIds }: Reach): string {
  const parts = [
    projectIds.length > 0 && plural(projectIds.length, 'project'),
    flowIds.length > 0 && plural(flowIds.length, 'single flow'),
  ].filter((part) => part !== false);
  return parts.length === 0 ? 'Nothing chosen yet' : `Chosen: ${parts.join(' and ')}`;
}
