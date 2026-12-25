import { hasCode } from '@/api/errors';
import type { ValidationReport } from '@/api/types';
import type { Validation } from './editor-store';

const PAUSE_MS = 300;

interface ValidationOptions {
  validate: (signal: AbortSignal) => Promise<ValidationReport>;
  getLast: () => ValidationReport | null;
  onResult: (validation: Validation) => void;
  /** The session is gone, or the user may not use it any more. */
  onRefused: () => void;
}

/** Asks the server to check the working copy. Only the answer to the latest question counts. */
export class ValidationRunner {
  private question = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: ValidationOptions) {}

  /** The graph changed, so an answer that is still on its way is about an older one. */
  invalidate(): void {
    this.stop();
    this.options.onResult({ kind: 'checking', report: this.options.getLast() });
  }

  request(delay = PAUSE_MS): void {
    this.invalidate();
    const { signal } = this.question;
    this.timer = setTimeout(() => void this.run(signal), delay);
  }

  stop(): void {
    this.question.abort();
    this.question = new AbortController();
    clearTimeout(this.timer);
  }

  private async run(signal: AbortSignal): Promise<void> {
    let result: Validation;
    try {
      result = { kind: 'done', report: await this.options.validate(signal) };
    } catch (error) {
      if (hasCode(error, 'UNAUTHENTICATED')) {
        return;
      }
      result = { kind: 'failed', report: this.options.getLast(), error };
      if (hasCode(error, 'NOT_FOUND', 'ACCESS_DENIED')) {
        this.options.onRefused();
      }
    }
    if (!signal.aborted) {
      this.options.onResult(result);
    }
  }
}
