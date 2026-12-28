import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { PasswordLinkSection } from './password-link';

interface NewAddressDialogProps {
  user: User;
  onClose: () => void;
}

// For someone who was invited. The link that they got ended with the old address.
export function NewAddressDialog({ user, onClose }: NewAddressDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`${user.displayName} needs a new link`}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="flex flex-col gap-4">
        <Notice>
          The address is now <span className="break-all">{user.email}</span>. The link from before
          no longer works.
        </Notice>
        <PasswordLinkSection user={user} />
      </div>
    </Dialog>
  );
}
