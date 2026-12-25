import { Notice } from '@/components/ui/notice';
import { providerErrorText } from './provider-errors';
import type { ProviderTab } from './provider-tab';

interface ProviderProgressProps {
  tab: ProviderTab;
  provider: string;
  /** What to say before the tab is open, and after it did its work. */
  closed: string;
  done: string;
}

/** What is going on in the second tab. */
export function ProviderProgress({ tab, provider, closed, done }: ProviderProgressProps) {
  if (tab.kind === 'failed') {
    return <Notice tone="danger">{providerErrorText(tab.error, provider)}</Notice>;
  }
  if (tab.kind === 'blocked') {
    return (
      <Notice tone="danger">
        Your browser did not open the new tab. Allow pop-ups for Guardian, then try again.
      </Notice>
    );
  }
  return (
    <p aria-live="polite" className="text-muted">
      {tab.kind === 'closed' && closed}
      {tab.kind === 'open' && `Sign in to ${provider} in the new tab, then come back here.`}
      {tab.kind === 'done' && done}
    </p>
  );
}
