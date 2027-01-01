import { Ellipsis, FileUp } from 'lucide-react';
import { useState } from 'react';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Notice } from '@/components/ui/notice';
import { ImportFlowDialog } from '@/features/flows';

interface FlowMenuProps {
  flow: Flow;
  /** Whether this person has changes that are not in a draft yet. */
  hasUnsavedChanges: boolean;
}

/** What is rarely done with a flow. */
export function FlowMenu({ flow, hasUnsavedChanges }: FlowMenuProps) {
  const [isImporting, setImporting] = useState(false);
  return (
    <>
      <Menu
        trigger={
          <Button size="icon" aria-label="More actions for this flow">
            <Ellipsis aria-hidden />
          </Button>
        }
      >
        <MenuItem onSelect={() => setImporting(true)}>
          <FileUp aria-hidden /> Import the next version
        </MenuItem>
      </Menu>
      {isImporting && (
        <ImportFlowDialog flow={flow} onClose={() => setImporting(false)}>
          {hasUnsavedChanges && (
            <Notice tone="warning">
              You have changes that are not in a draft yet. They stay beside the import, but once
              you save one of the two, the other can no longer be saved.
            </Notice>
          )}
        </ImportFlowDialog>
      )}
    </>
  );
}
