import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode, type ApiError } from '@/api/errors';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { projectsQuery } from '@/features/projects';
import { ImportFailure } from './import-failure';
import { ImportSource, useImportSource, type ImportWay } from './import-source';
import { MissingServices, useServiceChoices } from './missing-services';
import { useImportFlow } from './use-open-editor';

interface ImportFlowDialogProps {
  /** The flow that gets a new draft. Without it, a new flow begins. */
  flow?: Flow;
  /** The project to begin with, when the user may add flows to it. */
  projectId?: number | undefined;
  /** What people should know before they go on. */
  children?: ReactNode;
  onClose: () => void;
}

/** Opens an exported flow in the editor, as a new flow or as the next draft of an existing one. */
export function ImportFlowDialog({ flow, projectId, children, onClose }: ImportFlowDialogProps) {
  const projects = (useQuery(projectsQuery).data ?? []).filter((it) => hasAccess(it, 'EDITOR'));
  const [chosenId, setChosenId] = useState(projectId);
  /** Why there is nothing to send. */
  const [problem, setProblem] = useState<string | null>(null);
  /** Which of the two ways was tried last. What the server said is only about that one. */
  const [tried, setTried] = useState<ImportWay | null>(null);
  const [needsInput, setNeedsInput] = useState(false);
  /** Services of the flow that the project does not have, as far as the server has said it. */
  const [missing, setMissing] = useState<string[]>([]);
  const load = useImportFlow();
  const project = projects.length === 1 ? projects[0] : projects.find(({ id }) => id === chosenId);
  const targetId = flow?.project.id ?? project?.id;
  const source = useImportSource();
  const isAnswered = tried === source.way;
  const asked = isAnswered ? missing : [];
  const services = useServiceChoices(targetId, asked);
  const hasTried = isAnswered && needsInput;

  // What the server said is about one flow in one project.
  const startAgain = () => {
    load.reset();
    services.reset();
    setMissing([]);
    setProblem(null);
    setTried(null);
    setNeedsInput(false);
  };
  const open = async () => {
    const read = await source.read();
    if (!isAnswered) {
      startAgain();
    }
    setTried(source.way);
    setNeedsInput(true);
    setProblem('problem' in read ? read.problem : null);
    if ('problem' in read || targetId === undefined || !services.canContinue) {
      return;
    }
    setNeedsInput(false);
    load.mutate(
      {
        file: read.text,
        target: flow ? { flowId: flow.id } : { projectId: targetId },
        services: Object.fromEntries([...services.chosen].filter(([name]) => asked.includes(name))),
      },
      { onError: (error) => isAboutServices(error) && setMissing(error.services) },
    );
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      className="max-w-2xl"
      title={flow ? 'Import the next version' : 'Import a flow'}
      description={
        flow
          ? `The flow that you import takes the place of all stages. ${flow.newestVersion.status === 'DRAFT' ? `Saving it changes the draft, version ${flow.newestVersion.version}` : 'Saving it makes a new version'}, and the flow keeps its name.`
          : 'Use what “Export as a file” gives, also of another Guardian. The flow gets its name from it.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="import-flow" variant="primary" pending={load.isPending}>
            Open in the editor
          </Button>
        </>
      }
    >
      <form
        id="import-flow"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void open();
        }}
      >
        {children}
        <ImportSource onChange={startAgain} source={source} problem={isAnswered ? problem : null} />
        {!flow && (
          <Field
            label="Project"
            hint="It decides who has access to the flow, and which services it can use."
            error={hasTried && !project && 'Choose a project'}
          >
            {(control) => (
              <Select
                {...control}
                value={project?.id}
                options={projects.map(({ id, name }) => ({ value: id, label: name }))}
                placeholder="Choose a project"
                onChange={(id) => {
                  startAgain();
                  setChosenId(id);
                }}
              />
            )}
          </Field>
        )}
        {asked.length > 0 && (
          <MissingServices names={asked} choices={services} hasTried={hasTried} />
        )}
        {isAnswered && !isAboutServices(load.error) && <ImportFailure error={load.error} />}
      </form>
    </Dialog>
  );
}

const isAboutServices = (error: unknown): error is ApiError =>
  hasCode(error, 'SERVICE_NOT_IN_PROJECT');
