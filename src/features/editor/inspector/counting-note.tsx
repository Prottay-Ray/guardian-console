import type { ReactNode } from 'react';
import type { Stage } from '@/api/types';
import { TextButton } from '@/components/ui/text-link';
import { countingOf, nameOf, topologyOf } from '@/features/flow-graph';
import { useEditor, useEditorState } from '../editor-context';

/** Says whether a stage counts exactly once, and what would make it so. */
export function CountingNote({ stage }: { stage: Stage }) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const counting = countingOf(graph).get(stage.stageKey);
  if (counting === undefined) {
    return null;
  }
  if (counting === 'start') {
    return <Note>Each request to {nameOf(stage)} starts a new run.</Note>;
  }
  const topology = topologyOf(graph);
  if (counting === 'once') {
    return (
      <Note>
        <Strong>
          {topology.repeats(stage.stageKey) && 'Each repetition of '}
          {nameOf(stage)} counts exactly once,
        </Strong>{' '}
        because the run is in Redis before or after it.
      </Note>
    );
  }
  const before = topology.predecessorsOf(stage.stageKey);
  const inCookie = graph.stages.filter(
    (it) => it !== stage && it.contextStoragePolicy === 'CLIENT' && before.includes(it.stageKey),
  );
  const isEnd = topology.roleOf(stage.stageKey) === 'end';
  return (
    <Note>
      <Strong>{nameOf(stage)} can be repeated with an older cookie.</Strong> If it has to count
      exactly once, keep the run in Redis {isEnd ? 'after ' : 'here or after '}
      {inCookie.map((it, index) => (
        <span key={it.stageKey}>
          {index > 0 && ' and '}
          <TextButton onClick={() => editor.goTo(it.stageKey, 'contextStoragePolicy')}>
            {nameOf(it)}
          </TextButton>
        </span>
      ))}
      .
    </Note>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="rounded-md bg-hover px-3 py-2 text-xs text-muted">{children}</p>;
}

function Strong({ children }: { children: ReactNode }) {
  return <span className="font-medium text-ink">{children}</span>;
}
