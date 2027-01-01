import type { Credential } from '@/api/types';
import type { Tone } from '@/components/ui/badge';

export type CredentialState = 'Active' | 'Retiring' | 'Expired' | 'Revoked';

/** The server leaves a credential as RETIRING after its end date, although it no longer works. */
export function credentialState(credential: Credential, now: number): CredentialState {
  if (credential.status === 'REVOKED') {
    return 'Revoked';
  }
  if (credential.expiresAt !== null && Date.parse(credential.expiresAt) <= now) {
    return 'Expired';
  }
  return credential.status === 'RETIRING' ? 'Retiring' : 'Active';
}

/** Whether a service can still connect with it. */
export const canSignIn = (credential: Credential, now: number) =>
  ['Active', 'Retiring'].includes(credentialState(credential, now));

export const CREDENTIAL_TONES: Record<CredentialState, Tone> = {
  Active: 'success',
  Retiring: 'warning',
  Expired: 'neutral',
  Revoked: 'neutral',
};
