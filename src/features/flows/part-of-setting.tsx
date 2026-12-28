import type { FlowSetting, PublicationState } from '@/api/types';
import { partText } from './settings';

/** Says whom a version is for that runs only for a part of the setting until another one starts. */
export function PartOfSetting({
  setting,
  state,
}: {
  setting: FlowSetting;
  state: PublicationState;
}) {
  const text = partText(setting, state);
  return text && <span className="text-xs break-words text-muted">for {text}</span>;
}
