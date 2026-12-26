import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode, type ApiError } from '@/api/errors';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FileInput } from '@/components/ui/file-input';
import { Select } from '@/components/ui/select';
import { projectsQuery } from '@/features/projects';
import { ImportFailure } from './import-failure';
import { MissingServices, useServiceChoices } from './missing-services';
import { useImportFlow } from './use-open-editor';

/** More than the server takes. Reading a wrong file of many gigabytes would stop the page. */
const MAX_BYTES = 5_000_000;

interface ImportFlowDialogProps {
  /** The flow that gets a new draft. Without it, the file becomes a new flow. */
  flow?: Flow;
  /** The project to begin with, when the user may add flows to it. */
  projectId?: number | undefined;
  /** What people should know before they go on. */
  children?: ReactNode;
  onClose: () => void;
}

/** Opens the flow of a file in the editor, as a new flow or as the next draft of an existing one. */
export function ImportFlowDialog({ flow, projectId, children, onClose }: ImportFlowDialogProps) {
  const projects = (useQuery(projectsQuery).data ?? []).filter((it) => hasAccess(it, 'EDITOR'));
  const [chosenId, setChosenId] = useState(projectId);
  const [file, setFile] = useState<File | null>(null);
  const [unreadable, setUnreadable] = useState<string | null>(null);
  const [hasTried, setTried] = useState(false);
  /** Services of the file that the project does not have, as far as the server has said it. */
  const [missing, setMissing] = useState<string[]>([]);
  const load = useImportFlow();
  const project = projects.length === 1 ? projects[0] : projects.find(({ id }) => id === chosenId);
  const targetId = flow?.project.id ?? project?.id;
  const services = useServiceChoices(targetId, missing);

  // What the server said is about one file in one project.
  const startAgain = () => {
    load.reset();
    services.reset();
    setMissing([]);
    setUnreadable(null);
    setTried(false);
  };
  const open = async () => {
    setTried(true);
    if (!file || targetId === undefined || !services.canContinue) {
      return;
    }
    const text = await readText(file);
    if (text === null) {
      setUnreadable('This file cannot be read, or is too large for a flow');
      return;
    }
    setTried(false);
    load.mutate(
      {
        file: text,
        target: flow ? { flowId: flow.id } : { projectId: targetId },
        services: Object.fromEntries(services.chosen),
      },
      { onError: (error) => isAboutServices(error) && setMissing(error.services) },
    );
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={flow ? 'Import a file' : 'Import a flow'}
      description={
        flow
          ? `The file takes the place of all stages. ${flow.newestVersion.status === 'DRAFT' ? `Saving it changes the draft, version ${flow.newestVersion.version}` : 'Saving it makes a new version'}, and the flow keeps its name.`
          : 'Use a file from “Download for tests”, also of another Guardian. The flow gets its name from it.'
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
        <Field
          label="File"
          hint="Nothing is saved before you do it in the editor."
          error={unreadable ?? (hasTried && !file && 'Choose a file')}
        >
          {(control) => (
            <FileInput
              {...control}
              file={file}
              placeholder="a flow file"
              accept=".json,application/json"
              onChange={(chosen) => {
                startAgain();
                setFile(chosen);
              }}
            />
          )}
        </Field>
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
        {missing.length > 0 && (
          <MissingServices names={missing} choices={services} hasTried={hasTried} />
        )}
        {!isAboutServices(load.error) && <ImportFailure error={load.error} />}
      </form>
    </Dialog>
  );
}

const isAboutServices = (error: unknown): error is ApiError =>
  hasCode(error, 'SERVICE_NOT_IN_PROJECT');

async function readText(file: File): Promise<string | null> {
  if (file.size > MAX_BYTES) {
    return null;
  }
  try {
    return await file.text();
  } catch {
    // It was moved or deleted after it was chosen, or it is a folder.
    return null;
  }
}
