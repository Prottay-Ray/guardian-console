import { FileUp, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportFlowDialog } from './import-flow-dialog';
import { NewFlowDialog } from './new-flow-dialog';

/** A flow is built from nothing, or comes from a file. */
export type NewFlowWay = 'build' | 'import';

interface NewFlowButtonsProps {
  onChoose: (way: NewFlowWay) => void;
  /** False where something else has to be done first. */
  isMain?: boolean;
}

export function NewFlowButtons({ onChoose, isMain = true }: NewFlowButtonsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => onChoose('import')}>
        <FileUp aria-hidden /> Import
      </Button>
      <Button {...(isMain && { variant: 'primary' })} onClick={() => onChoose('build')}>
        <Plus aria-hidden /> New flow
      </Button>
    </div>
  );
}

interface NewFlowDialogsProps {
  way: NewFlowWay | null;
  /** The project to begin with, when the user may add flows to it. */
  projectId: number | undefined;
  onClose: () => void;
}

/** Apart from the buttons, which can move while a dialog is open. */
export function NewFlowDialogs({ way, projectId, onClose }: NewFlowDialogsProps) {
  switch (way) {
    case 'build':
      return <NewFlowDialog projectId={projectId} onClose={onClose} />;
    case 'import':
      return <ImportFlowDialog projectId={projectId} onClose={onClose} />;
    default:
      return null;
  }
}
