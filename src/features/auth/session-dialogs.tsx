import { create } from 'zustand';
import { ConfirmIdentityDialog } from './confirm-identity-dialog';
import { NetworkRefusedPage } from './network-refused-page';
import { useSession } from './session';
import { SignInAgainDialog } from './sign-in-again-dialog';

interface Confirmation {
  settle: ((confirmed: boolean) => void) | null;
}

const useConfirmation = create<Confirmation>(() => ({ settle: null }));

/** Asks who the person is before a sensitive action. Resolves to false when they cancel. */
export function askToConfirm(): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmation.getState().settle?.(false);
    useConfirmation.setState({
      settle: (confirmed) => {
        useConfirmation.setState({ settle: null });
        resolve(confirmed);
      },
    });
  });
}

export function SessionDialogs() {
  const settle = useConfirmation((state) => state.settle);
  const { expired, networkRefused } = useSession();
  if (networkRefused) {
    return <NetworkRefusedPage />;
  }
  return (
    <>
      {settle && !expired && <ConfirmIdentityDialog settle={settle} />}
      {expired && <SignInAgainDialog />}
    </>
  );
}
