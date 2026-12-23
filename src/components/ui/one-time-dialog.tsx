import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Dialog } from './dialog';

interface OneTimeDialogProps {
  title: string;
  description: string;
  /** What people confirm before the dialog can be closed. */
  confirmation: string;
  onClose: () => void;
  children: ReactNode;
}

/** Shows something that cannot be shown again, so it only closes after a confirmation. */
export function OneTimeDialog({
  title,
  description,
  confirmation,
  onClose,
  children,
}: OneTimeDialogProps) {
  const [isConfirmed, setConfirmed] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      dismissible={false}
      title={title}
      description={description}
      footer={
        <Button variant="primary" disabled={!isConfirmed} onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {children}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={isConfirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="size-4 accent-accent"
          />
          {confirmation}
        </label>
      </div>
    </Dialog>
  );
}
