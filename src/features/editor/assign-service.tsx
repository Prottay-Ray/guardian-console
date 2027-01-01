import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/features/auth';
import { projectQuery } from '@/features/projects';
import { AssignServicesDialog } from '@/features/services';
import { useEditorState } from './editor-context';

/** For a project without services. Only administrators can change that, so others see nothing. */
export function AssignServiceButton() {
  const isAdmin = useIsAdmin();
  const project = useQuery(projectQuery(useEditorState((state) => state.projectId))).data;
  const [isOpen, setOpen] = useState(false);
  if (!project || !isAdmin) {
    return null;
  }
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Assign services
      </Button>
      {isOpen && <AssignServicesDialog project={project} onClose={() => setOpen(false)} />}
    </>
  );
}
