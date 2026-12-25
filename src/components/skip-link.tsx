interface SkipLinkProps {
  /** Without the "#". The element needs a tabIndex to take the focus. */
  target: string;
  children: string;
}

/** The first stop with Tab. It is only visible while it has the focus. */
export function SkipLink({ target, children }: SkipLinkProps) {
  return (
    <a
      href={`#${target}`}
      className="sr-only z-50 rounded bg-surface p-2 focus:not-sr-only focus:absolute"
    >
      {children}
    </a>
  );
}
