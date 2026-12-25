import type { User } from '@/api/types';
import { CopyField } from '@/components/ui/copy-field';
import { useProviderName } from '@/features/auth';

/** Takes the place of the password for people who sign in with the identity provider. */
export function ProviderSection({ user }: { user: User }) {
  const provider = useProviderName();
  if (user.linked) {
    return (
      <p className="text-muted">
        {user.displayName} signs in with {provider}. The password is there, and Guardian has none.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">
        {user.displayName} signs in with {provider} and the address {user.email}. They need no link,
        and Guardian does not tell them. Pass on where Guardian is:
      </p>
      <CopyField label="Address to pass on" value={window.location.origin} />
    </div>
  );
}
