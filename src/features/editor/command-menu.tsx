import { Command } from 'cmdk';
import { Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { useFocusReturn } from '@/components/ui/use-focus-return';
import { nameOf, stagesInOrder } from '@/features/flow-graph';
import { useEditor, useEditorState } from './editor-context';
import type { EditorView } from './editor-view';
import { useActiveServices } from './project-services';
import type { Saving } from './use-saving';
import { useRemoveSelection } from './use-remove-selection';

interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  onShowProblems: () => void;
  onTryOut: () => void;
  saving: Saving;
}

export function CommandMenu(props: CommandMenuProps) {
  const focus = useFocusReturn();
  return (
    <Primitive.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 animate-appear bg-overlay" />
        <Primitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={focus.remember}
          onCloseAutoFocus={focus.giveBack}
          className="fixed top-24 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 animate-pop overflow-hidden rounded-xl border border-line bg-surface shadow-floating"
        >
          <Primitive.Title className="sr-only">Commands</Primitive.Title>
          <Commands {...props} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

function Commands({
  onOpenChange,
  view,
  onViewChange,
  onShowProblems,
  onTryOut,
  saving,
}: CommandMenuProps) {
  const editor = useEditor();
  const graph = useEditorState((state) => state.graph);
  const hasSelection = useEditorState(
    ({ selection }) => selection.stageKeys.length + selection.connectorIds.length > 0,
  );
  const services = useActiveServices();
  const removeSelection = useRemoveSelection();
  const run = (action: () => void) => () => {
    onOpenChange(false);
    // An action can put the cursor into a field, which the closing menu then leaves there.
    setTimeout(action, 0);
  };
  return (
    <Command label="Commands" loop>
      <Command.Input
        placeholder="Search for a stage or an action"
        className="h-11 w-full border-b border-line bg-transparent px-4 text-base outline-none placeholder:text-muted"
      />
      <Command.List className="max-h-80 overflow-y-auto p-1.5">
        <Command.Empty className="px-3 py-6 text-center text-muted">
          <span role="status">Nothing found</span>
        </Command.Empty>
        <Group heading="Add a stage">
          {services.map((service) => (
            <Item
              key={service.id}
              value={`add ${service.name}`}
              onSelect={run(() => editor.addForService(service.id))}
            >
              Add a stage for {service.name}
            </Item>
          ))}
        </Group>
        <Group heading="Go to a stage">
          {stagesInOrder(graph).map((stage) => (
            <Item
              key={stage.stageKey}
              value={`go ${nameOf(stage)} ${stage.stageKey}`}
              onSelect={run(() => editor.goTo(stage.stageKey))}
            >
              {nameOf(stage)}
            </Item>
          ))}
        </Group>
        <Group heading="Actions">
          <Item value="save draft" onSelect={run(saving.saveDraft)}>
            Save draft
          </Item>
          <Item value="finalize" onSelect={run(saving.startFinalize)}>
            Finalize
          </Item>
          <Item value="undo" onSelect={run(() => editor.history.undo())}>
            Undo
          </Item>
          <Item value="redo" onSelect={run(() => editor.history.redo())}>
            Redo
          </Item>
          <Item value="tidy up arrange" onSelect={run(() => editor.tidy())}>
            Tidy up the canvas
          </Item>
          {hasSelection && (
            <Item value="delete selection" onSelect={run(removeSelection)}>
              Delete the selection
            </Item>
          )}
          <Item value="problems" onSelect={run(onShowProblems)}>
            Show problems
          </Item>
          <Item value="try it out test curl request" onSelect={run(onTryOut)}>
            Try it out
          </Item>
          <Item
            value="flow settings context share requests"
            onSelect={run(() => editor.goTo(null, 'contextPropagationEnabled'))}
          >
            Flow settings
          </Item>
          <Item
            value="switch view outline canvas"
            onSelect={run(() => onViewChange(view === 'canvas' ? 'outline' : 'canvas'))}
          >
            Switch to the {view === 'canvas' ? 'outline' : 'canvas'}
          </Item>
        </Group>
      </Command.List>
    </Command>
  );
}

function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted"
    >
      {children}
    </Command.Group>
  );
}

function Item({
  value,
  onSelect,
  children,
}: {
  value: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="cursor-pointer truncate rounded px-2.5 py-1.5 data-[selected=true]:bg-hover"
    >
      {children}
    </Command.Item>
  );
}
