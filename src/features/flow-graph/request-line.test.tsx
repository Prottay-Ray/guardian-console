import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequestLine } from './request-line';

const textOf = (matcher: string | null) =>
  render(<RequestLine matcher={matcher} />).container.textContent;

describe('RequestLine', () => {
  it('shows the method and the path', () => {
    expect(textOf('request.method == "POST" && request.path == "/bookings"')).toBe(
      'POST /bookings',
    );
  });

  it('shows an expression in full when it has no single method and path', () => {
    const source = 'request.path == "/a" || request.path == "/b"';
    expect(textOf(source)).toBe(source);
  });

  it('counts the conditions beside the path', () => {
    const source =
      'request.method == "GET" && request.path == "/a" && "type" in request.query && !("b" in request.query)';
    expect(textOf(source)).toBe('GET /a2 conditions');
  });

  it('says when the path is not entered yet', () => {
    expect(textOf('request.method == "PUT" && request.path == <"">')).toBe('PUT path not set');
  });

  it('says when no request is set', () => {
    expect(textOf(null)).toBe('Request not set');
  });
});
