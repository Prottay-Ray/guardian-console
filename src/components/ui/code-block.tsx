import { CopyButton } from './copy-button';

interface CodeBlockProps {
  /** Names the text for people who cannot see it, such as "Dependency". */
  label: string;
  code: string;
}

/** Text to paste somewhere else, such as lines of a file or a command. */
export function CodeBlock({ label, code }: CodeBlockProps) {
  return (
    <div className="relative">
      <pre
        role="group"
        aria-label={label}
        className="rounded-md border border-line bg-canvas py-2 pr-10 pl-3 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap"
      >
        {code}
      </pre>
      <CopyButton
        aria-label={`Copy ${label.toLowerCase()}`}
        className="absolute top-1.5 right-1.5 bg-canvas"
        getText={() => code}
      />
    </div>
  );
}
