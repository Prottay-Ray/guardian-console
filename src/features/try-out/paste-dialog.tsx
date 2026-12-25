import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { readCurl, type CurlProblem, type PastedRequests } from './model/curl';

const PROBLEMS: Record<CurlProblem, string> = {
  'other-shell':
    'This is for the Windows command line. In the network tab of the browser, choose "Copy as cURL (bash)".',
  'no-curl': 'There is no curl command in this text.',
  'no-address': 'A curl command has no address.',
};

interface PasteDialogProps {
  onPaste: (pasted: PastedRequests) => void;
  onClose: () => void;
}

/** The command is read here in the browser. It is never run, and never sent as it is. */
export function PasteDialog({ onPaste, onClose }: PasteDialogProps) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<CurlProblem | null>(null);
  const read = () => {
    const pasted = readCurl(text);
    if (typeof pasted === 'string') {
      setProblem(pasted);
    } else {
      onPaste(pasted);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Paste curl"
      description="Several commands become several requests. Guardian reads them and never runs them."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={read}>
            Add requests
          </Button>
        </>
      }
    >
      <Field
        label="Commands"
        error={problem && PROBLEMS[problem]}
        hint="Passwords, cookies and tokens in headers are taken out before anything is sent. The address and the body are kept, so remove what is secret or personal there."
      >
        {(control) => (
          <Textarea
            {...control}
            rows={8}
            className="font-mono text-xs"
            canCopy={false}
            spellCheck={false}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setProblem(null);
            }}
          />
        )}
      </Field>
    </Dialog>
  );
}
