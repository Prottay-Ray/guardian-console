import { useState } from 'react';
import { Field, Textarea } from '@/components/ui/field';
import { FileInput } from '@/components/ui/file-input';
import { Segmented } from '@/components/ui/segmented';

/** More than the server takes. Reading a wrong file of many gigabytes would stop the page. */
const MAX_BYTES = 5_000_000;

export type ImportWay = 'file' | 'paste';
const WAYS = [
  { value: 'file', label: 'From a file' },
  { value: 'paste', label: 'Paste JSON' },
] as const;
const HINT = 'Nothing is saved before you do it in the editor.';

/** The text of a flow, or why there is none. */
export type SourceText = { text: string } | { problem: string };

/** Where the JSON of a flow comes from. Both ways keep what they have when somebody looks at the other. */
export function useImportSource() {
  const [way, setWay] = useState<ImportWay>('file');
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState('');
  return {
    way,
    file,
    pasted,
    setWay,
    setFile,
    setPasted,
    read: () => (way === 'file' ? readFile(file) : readPasted(pasted)),
  };
}

interface ImportSourceProps {
  source: ReturnType<typeof useImportSource>;
  problem: string | null;
  /** What the server has answered is about something else then. */
  onChange: () => void;
}

export function ImportSource({ source, problem, onChange }: ImportSourceProps) {
  const { way, file, pasted, setWay, setFile, setPasted } = source;
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label="Where the flow comes from"
        className="self-start"
        value={way}
        options={WAYS}
        onChange={setWay}
      />
      {way === 'file' ? (
        <Field key="file" label="File" hint={HINT} error={problem}>
          {(control) => (
            <FileInput
              {...control}
              file={file}
              placeholder="a flow file"
              accept=".json,application/json"
              onChange={(chosen) => {
                onChange();
                setFile(chosen);
              }}
            />
          )}
        </Field>
      ) : (
        <Field key="paste" label="JSON of the flow" hint={HINT} error={problem}>
          {(control) => (
            <Textarea
              {...control}
              className="h-72 resize-y font-mono text-xs"
              placeholder={'{\n  "formatVersion": 1,\n  …'}
              spellCheck={false}
              autoComplete="off"
              wrap="off"
              value={pasted}
              onChange={(event) => {
                onChange();
                setPasted(event.target.value);
              }}
            />
          )}
        </Field>
      )}
    </div>
  );
}

async function readFile(file: File | null): Promise<SourceText> {
  if (!file) {
    return { problem: 'Choose a file' };
  }
  const unreadable = { problem: 'This file cannot be read, or is too large for a flow' };
  if (file.size > MAX_BYTES) {
    return unreadable;
  }
  try {
    return { text: await file.text() };
  } catch {
    // It was moved or deleted after it was chosen, or it is a folder.
    return unreadable;
  }
}

function readPasted(text: string): SourceText {
  if (text.trim() === '') {
    return { problem: 'Paste the JSON of a flow' };
  }
  return new Blob([text]).size > MAX_BYTES ? { problem: 'This is too large for a flow' } : { text };
}
