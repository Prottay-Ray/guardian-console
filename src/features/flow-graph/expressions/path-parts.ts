import type { Stage } from '@/api/types';
import { validatorOf } from '../model/stage';
import { parseMatcher } from './matcher';
import type { Comparison } from './rules';
import { PATH_PATTERN, withoutText } from './syntax';

/** The way an expression reads one part of a path, such as `request.segments[1]`. */
export const PATH_PART = /^request\.segments\[\d+\]$/;

/** A part of a path that is another one in each request, such as the ID of a trip. */
export interface PathPart {
  operand: string;
  /** The path up to it, such as `/trips/{}`. */
  upTo: string;
}

/** Only whole parts, because a form cannot take the ID out of `/trip-{}`. */
export function changingParts(stage: Stage): PathPart[] {
  const parts = parseMatcher(stage.identifier?.requestMatcher ?? '')
    ?.path.split('/')
    .slice(1);
  return (parts ?? []).flatMap((part, index) =>
    part === '{}'
      ? [
          {
            operand: `request.segments[${index}]`,
            upTo: `/${parts?.slice(0, index + 1).join('/')}`,
          },
        ]
      : [],
  );
}

/** The changing parts that neither the lookup nor the check reads. Anyone can put another ID there. */
export function uncheckedParts(stage: Stage): PathPart[] {
  const read = `${stage.identifier?.lookupParams} ${validatorOf(stage).requestValidator}`;
  return read.includes('request.path')
    ? []
    : changingParts(stage).filter((it) => !read.includes(it.operand));
}

/**
 * A part of a path is always a text, and never equals a number. So a value that is compared with one
 * is written as `string(…)`.
 */
export function comparedAsText({ left, operator, right }: Comparison): Comparison {
  return { left: asTextFor(right, left), operator, right: asTextFor(left, right) };
}

function asTextFor(other: string, operand: string): string {
  const needsText =
    PATH_PART.test(other) && PATH_PATTERN.test(operand) && !/^request\.(?!body)/.test(operand);
  return needsText ? `string(${operand})` : operand;
}

/** The operand as people type it: `string(…)` says nothing new beside a part of a path. */
export function shownOperand(comparison: Comparison, side: 'left' | 'right'): string {
  const other = comparison[side === 'left' ? 'right' : 'left'];
  return PATH_PART.test(other) ? withoutText(comparison[side]) : comparison[side];
}
