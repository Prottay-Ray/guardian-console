import { ApiError, failureText, type FieldError } from '@/api/errors';
import { Notice } from '@/components/ui/notice';

const SHOWN = 10;
const PREFIX = 'file.';

/** Says what is wrong with an exported flow, with the place of every mistake. */
export function ImportFailure({ error }: { error: Error | null }) {
  const text = failureText(error);
  if (!text) {
    return null;
  }
  const mistakes = error instanceof ApiError ? error.fieldErrors : [];
  if (mistakes.length === 0) {
    return <Notice tone="danger">{text}</Notice>;
  }
  return (
    <Notice tone="danger">
      <p className="font-medium">This is not a flow that Guardian can read.</p>
      <ul className="mt-1 flex flex-col gap-1">
        {mistakes.slice(0, SHOWN).map((mistake, index) => (
          <li key={index}>
            <Mistake {...mistake} />
          </li>
        ))}
      </ul>
      {mistakes.length > SHOWN && (
        <p className="mt-1">And {mistakes.length - SHOWN} more mistakes.</p>
      )}
    </Notice>
  );
}

/** The messages of the server go on from the place, such as "is not a known field". */
function Mistake({ field, message }: FieldError) {
  if (!field.startsWith(PREFIX)) {
    return <>The text {message}.</>;
  }
  return (
    <>
      <code className="font-mono text-xs wrap-anywhere">{field.slice(PREFIX.length)}</code>{' '}
      {message}.
    </>
  );
}
