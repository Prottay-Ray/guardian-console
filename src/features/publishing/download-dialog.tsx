import { useMutation } from '@tanstack/react-query';
import { flowsApi } from '@/api/endpoints';
import type { Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { textLink } from '@/components/ui/text-link';
import { saveFile } from '@/lib/save-file';
import { PublishFailure } from './publish-failure';

const DOCS =
  'https://github.com/Prottay-Ray/guardian-java-sdk/blob/main/docs/testing.md#test-your-application';

interface DownloadDialogProps {
  flow: Flow;
  version: FlowVersion;
  onClose: () => void;
}

/** The file of a version, with the place where an application needs it. */
export function DownloadDialog({ flow, version, onClose }: DownloadDialogProps) {
  const download = useMutation({
    mutationFn: () => flowsApi.getVersionFile(flow.id, version.id),
    onSuccess: ({ name, content }) => {
      saveFile(content, name ?? `flow-${flow.id}.json`);
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={`Export version ${version.version} as a file`}
      description="Import it into another project or another Guardian, or test your application with it."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            pending={download.isPending}
            onClick={() => {
              download.mutate();
            }}
          >
            Export
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <PublishFailure error={download.error} flow={flow} versionId={version.id} />
        <p>
          For tests without a guardian-server, put it into{' '}
          <code className="font-mono text-xs">src/test/resources/flows/</code> of the application.{' '}
          <a href={DOCS} target="_blank" rel="noreferrer" className={textLink()}>
            How to test with it
          </a>
        </p>
      </div>
    </Dialog>
  );
}
