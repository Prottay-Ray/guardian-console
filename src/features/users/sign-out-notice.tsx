import type { User } from '@/api/types';
import { Notice } from '@/components/ui/notice';

interface SignOutNoticeProps {
  user: User;
  isSelf: boolean;
  hasNewAddress: boolean;
  usesPassword: boolean;
}

export function SignOutNotice({ user, isSelf, hasNewAddress, usesPassword }: SignOutNoticeProps) {
  return (
    <Notice tone={isSelf ? 'warning' : 'info'}>
      {hasNewAddress
        ? newAddressText(user, isSelf, usesPassword)
        : isSelf
          ? 'This signs you out everywhere. You then sign in again.'
          : `This signs ${user.displayName} out everywhere.`}
    </Notice>
  );
}

function newAddressText({ displayName, status }: User, isSelf: boolean, usesPassword: boolean) {
  if (isSelf) {
    return `This signs you out everywhere. Your agent tokens end, and open password links stop working. You then sign in with the new address${usesPassword ? ' and the same password' : ''}.`;
  }
  if (status === 'INVITED') {
    return usesPassword
      ? `The link that ${displayName} has stops working. You can create a new one right after saving.`
      : `${displayName} then signs in with the new address.`;
  }
  return `This signs ${displayName} out everywhere. Their agent tokens end, and open password links stop working.${usesPassword ? ' The password stays the same.' : ''}`;
}
