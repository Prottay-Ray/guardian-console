import { useState, type ReactNode } from 'react';
import type { AgentToken } from '@/api/types';
import { TextButton } from '@/components/ui/text-link';
import { plural } from '@/lib/format';

const SHOWN = 3;

/** The server leaves out the names of what the reader cannot open. */
interface MaybeNamed {
  id: number;
  name: string | null;
}

/** What a token can reach, as far as the reader may know it. */
export function TokenReach({ token }: { token: AgentToken }) {
  const [showsAll, setShowsAll] = useState(false);
  if (token.allFlows) {
    return (
      <>
        All flows<div className="text-xs text-muted">Also later ones</div>
      </>
    );
  }
  const entries = [
    ...listed(token.projects, 'project', () => 'with all flows'),
    ...listed(token.flows, 'flow', ({ project }) => project && `in ${project.name}`),
  ];
  if (entries.length === 0) {
    return <span className="text-muted">Nothing, because what was chosen has been deleted</span>;
  }
  const isLong = entries.length > SHOWN + 1;
  const hidden = entries.length - SHOWN;
  return (
    <>
      <ul className="flex flex-col gap-0.5">
        {showsAll || !isLong ? entries : entries.slice(0, SHOWN)}
      </ul>
      {isLong && (
        <TextButton
          className="mt-0.5 text-xs"
          aria-expanded={showsAll}
          aria-label={`${showsAll ? 'Show less' : `Show ${hidden} more`} of ${token.name}`}
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? 'Show less' : `Show ${hidden} more`}
        </TextButton>
      )}
    </>
  );
}

/** One line for each thing with a name, and one for all that the reader cannot open. */
function listed<T extends MaybeNamed>(
  things: readonly T[],
  kind: 'project' | 'flow',
  note: (thing: T) => ReactNode,
): ReactNode[] {
  const nameless = things.filter(({ name }) => name === null).length;
  const lines = things
    .filter(({ name }) => name !== null)
    .map((thing) => (
      <li key={`${kind}-${thing.id}`}>
        {thing.name} <span className="text-xs text-muted">{note(thing)}</span>
      </li>
    ));
  if (nameless > 0) {
    lines.push(
      <li key={`${kind}-nameless`} className="text-muted">
        {nameless === 1 ? `A ${kind}` : plural(nameless, kind)} that you cannot open
      </li>,
    );
  }
  return lines;
}
