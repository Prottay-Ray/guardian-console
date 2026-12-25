import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ActorName } from '@/features/auth';
import { audienceText } from '@/features/flows';
import { settingChanges } from './publish-plan';
import { SettingChangeList } from './setting-change-list';
import type { Publishing } from './use-publish';

/** Someone else published in the meantime. Says what they did, before it is replaced. */
export function PublishConflict({ publishing }: { publishing: Publishing }) {
  const { conflict, change } = publishing;
  if (!conflict) {
    return null;
  }
  if (conflict.kind === 'taken') {
    return (
      <Notice
        tone="warning"
        action={conflict.settings.map((setting) => (
          <Button
            key={setting.id}
            size="sm"
            onClick={() =>
              change({
                editingId: setting.id,
                isForAudiences: setting.audienceIds.length > 0,
                audienceIds: setting.audienceIds,
              })
            }
          >
            Change the setting for {targetText(setting.audienceIds)}
          </Button>
        ))}
      >
        There is already a setting for{' '}
        {conflict.settings.map(({ audienceIds }) => targetText(audienceIds)).join(', and one for ')}
        . An audience can only be in one setting. Leave it out here, or change the one that exists.
      </Notice>
    );
  }
  const { before, after } = conflict;
  if (!after) {
    return (
      <Notice tone="warning">
        Someone removed this setting while you had it open. Publishing now adds it again.
      </Notice>
    );
  }
  return (
    <Notice tone="warning">
      <p className="mb-2">
        <ActorName
          id={after.modifiedBy}
          name={after.modifiedByName}
          agent={after.modifiedByAgent}
        />{' '}
        {before
          ? 'changed this setting while you had it open:'
          : 'published here while you had this open:'}
      </p>
      <SettingChangeList changes={settingChanges(before, after)} />
      <p className="mt-2">Your input is still here. Publishing now replaces that change.</p>
    </Notice>
  );
}

function targetText(audienceIds: readonly string[]): string {
  return audienceIds.length === 0 ? 'the whole environment' : audienceText({ audienceIds });
}
