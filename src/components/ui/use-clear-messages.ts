import { useEffect } from 'react';
import { toast } from 'sonner';

/** Messages about an earlier action would lie on top of the buttons of a dialog that opens. */
export function useClearMessages(isOpen: boolean): void {
  useEffect(() => {
    if (isOpen) {
      toast.dismiss();
    }
  }, [isOpen]);
}
