import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { hasAccess } from '@/api/access';
import { Button } from '@/components/ui/button';
import { projectQuery } from '@/features/projects';
import { AssignServiceDialog } from '@/features/services';
import { useEditorState } from './editor-context';

/** For a project without services. Only its managers can change that, so others see nothing. */
export function AssignServiceButton() {
  const project = useQuery(projectQuery(useEditorState((state) => state.projectId))).data;
  const [isOpen, setOpen] = useState(false);
  // Someone who only has the flow gets no project here.
  if (!project || !hasAccess(project, 'MANAGER')) {
    return null;
  }
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Assign a service
      </Button>
      {isOpen && <AssignServiceDialog project={project} onClose={() => setOpen(false)} />}
    </>
  );
}
