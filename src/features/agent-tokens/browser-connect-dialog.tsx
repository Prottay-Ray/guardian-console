import { Button } from '@/components/ui/button';
import { CodeBlock } from '@/components/ui/code-block';
import { Dialog } from '@/components/ui/dialog';
import { browserStepsFor } from './connect-texts';

/** How an agent gets a token without anybody copying one. */
export function BrowserConnectDialog({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <Dialog
      open
      startsAtTitle
      onOpenChange={onClose}
      title="Connect with the browser"
      description="Your agent opens a page of Guardian, and you decide there what it can do. You do not copy a token."
      className="max-w-2xl"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="flex flex-col gap-5">
        <section aria-label="Claude Code" className="flex flex-col gap-4">
          <h3>Claude Code</h3>
          <ol className="flex flex-col gap-4">
            {browserStepsFor(url).map(({ text, label, code }, index) => (
              <li key={label} className="flex flex-col gap-1.5">
                <p>
                  {index + 1}. {text}
                </p>
                <CodeBlock label={label} code={code} />
              </li>
            ))}
          </ol>
        </section>
        <section aria-label="Another agent" className="flex flex-col gap-1.5">
          <h3>Another agent</h3>
          <p>
            Give it this address as a remote MCP server over HTTP. It opens the browser itself if it
            can sign in this way.
          </p>
          <CodeBlock label="Address" code={url} />
        </section>
        <p className="text-muted">
          Create a token instead for an agent that has no browser, or that asks you to come back to
          an application, such as Cursor.
        </p>
      </div>
    </Dialog>
  );
}
