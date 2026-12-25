import { Fragment } from 'react';
import { TOKENS } from './expressions/syntax';

// Text in quotes comes first, so that an operator within it is no place to break.
const BEFORE_OPERATOR = new RegExp(String.raw`(${TOKENS.STRING})|\s+(?=&&|\|\|)`, 'g');

/**
 * An expression that breaks where people would break it: before `&&` and `||`, then between words,
 * and after a dot only when a word alone does not fit.
 */
export function ExpressionText({ source }: { source: string }) {
  return clausesOf(source).map((clause, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="inline-block max-w-full">
        {clause.split(/\s+/).map((word, position) => (
          <Fragment key={position}>
            {position > 0 && ' '}
            <span className="inline-block max-w-full wrap-anywhere">
              {word.split(/(?<=\.)/).map((part, at) => (
                <Fragment key={at}>
                  {at > 0 && <wbr />}
                  {part}
                </Fragment>
              ))}
            </span>
          </Fragment>
        ))}
      </span>
    </Fragment>
  ));
}

function clausesOf(source: string): string[] {
  const clauses: string[] = [];
  let start = 0;
  for (const match of source.matchAll(BEFORE_OPERATOR)) {
    if (match[1] === undefined) {
      clauses.push(source.slice(start, match.index));
      start = match.index + match[0].length;
    }
  }
  return [...clauses, source.slice(start)];
}
