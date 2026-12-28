import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Checkbox } from './choice';
import { Dialog } from './dialog';

interface OneTimeDialogProps {
  title: string;
  description: string;
  /** What people confirm before the dialog can be closed. */
  confirmation: string;
  className?: string;
  /** Stays in sight below a long content. */
  status?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** Shows something that cannot be shown again, so it only closes after a confirmation. */
export function OneTimeDialog({
  title,
  description,
  confirmation,
  className,
  status,
  onClose,
  children,
}: OneTimeDialogProps) {
  const [isConfirmed, setConfirmed] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      dismissible={false}
      startsAtTitle
      className={className}
      title={title}
      description={description}
      status={status}
      footer={
        <>
          {/* Beside the button that waits for it, and never out of sight below a long text. */}
          <div className="mr-auto self-center">
            <Checkbox
              label={confirmation}
              checked={isConfirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
          </div>
          <Button variant="primary" disabled={!isConfirmed} onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">{children}</div>
    </Dialog>
  );
}
