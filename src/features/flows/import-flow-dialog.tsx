import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode, type ApiError } from '@/api/errors';
import type { Flow, Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { projectsQuery } from '@/features/projects';
import { ImportFailure } from './import-failure';
import { ImportSource, useImportSource, type ImportWay } from './import-source';
import { MissingServices, useServiceChoices } from './missing-services';
import { useImportFlow } from './use-open-editor';

/**
 * No project has this ID. The server reads the flow before it looks for the project, so it says what is wrong with
 * the flow while the project is still missing, and can never open anything.
 */
const NO_PROJECT = 0;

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
    if ('problem' in read || !services.canContinue) {
      return;
    }
    setNeedsInput(targetId === undefined);
    load.mutate(
      {
        file: read.text,
        target: flow ? { flowId: flow.id } : { projectId: targetId ?? NO_PROJECT },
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
      description={flow ? nextVersionText(flow) : NEW_FLOW_TEXT}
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
          <ProjectField
            projects={projects}
            project={project}
            isMissing={hasTried && !project}
            onChange={(id) => {
              // What is wrong with the flow itself is wrong in every project.
              if (!hasCode(load.error, 'INVALID_REQUEST')) {
                startAgain();
              }
              setChosenId(id);
            }}
          />
        )}
        {asked.length > 0 && targetId !== undefined && (
          <MissingServices
            projectId={targetId}
            names={asked}
            choices={services}
            hasTried={hasTried}
          />
        )}
        {isAnswered && <ImportFailure error={unexplained(load.error, targetId)} />}
      </form>
    </Dialog>
  );
}

interface ProjectFieldProps {
  projects: Project[];
  project: Project | undefined;
  /** It was not chosen, and nothing can go on without it. */
  isMissing: boolean;
  onChange: (id: number | undefined) => void;
}

function ProjectField({ projects, project, isMissing, onChange }: ProjectFieldProps) {
  return (
    <Field
      label="Project"
      hint="It decides who has access to the flow, and which services it can use."
      error={isMissing && 'Choose a project'}
    >
      {(control) => (
        <Select
          {...control}
          value={project?.id}
          options={projects.map(({ id, name }) => ({ value: id, label: name }))}
          placeholder="Choose a project"
          onChange={onChange}
        />
      )}
    </Field>
  );
}

const NEW_FLOW_TEXT =
  'Use what “Export as a file” gives, also of another Guardian. The flow gets its name from it.';

function nextVersionText({ newestVersion: { status, version } }: Flow): string {
  const saving =
    status === 'DRAFT'
      ? `Saving it changes the draft, version ${version}`
      : 'Saving it makes a new version';
  return `The flow that you import takes the place of all stages. ${saving}, and the flow keeps its name.`;
}

const isAboutServices = (error: unknown): error is ApiError =>
  hasCode(error, 'SERVICE_NOT_IN_PROJECT');

/** What the other parts of the dialog do not say already. */
function unexplained(error: Error | null, targetId: number | undefined): Error | null {
  const isOnlyProjectMissing = targetId === undefined && hasCode(error, 'NOT_FOUND');
  return isAboutServices(error) || isOnlyProjectMissing ? null : error;
}
