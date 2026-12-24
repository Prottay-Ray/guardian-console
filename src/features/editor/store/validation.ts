import { hasCode } from '@/api/errors';
import type { ValidationReport } from '@/api/types';
import type { Validation } from './editor-store';

const PAUSE_MS = 300;

interface ValidationOptions {
  validate: () => Promise<ValidationReport>;
  getLast: () => ValidationReport | null;
  onResult: (validation: Validation) => void;
  /** The session is gone, or the user may not use it any more. */
  onRefused: () => void;
}

/** Asks the server to check the working copy. Only the answer to the latest question counts. */
export class ValidationRunner {
  private question = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: ValidationOptions) {}

  /** The graph changed, so an answer that is still on its way is about an older one. */
  invalidate(): void {
    this.question += 1;
    clearTimeout(this.timer);
    this.options.onResult({ kind: 'checking', report: this.options.getLast() });
  }

  request(delay = PAUSE_MS): void {
    this.invalidate();
    this.timer = setTimeout(() => void this.run(), delay);
  }

  stop(): void {
    this.question += 1;
    clearTimeout(this.timer);
  }

  private async run(): Promise<void> {
    const question = this.question;
    let result: Validation;
    try {
      result = { kind: 'done', report: await this.options.validate() };
    } catch (error) {
      if (hasCode(error, 'UNAUTHENTICATED')) {
        return;
      }
      result = { kind: 'failed', report: this.options.getLast() };
      if (hasCode(error, 'NOT_FOUND', 'ACCESS_DENIED')) {
        this.options.onRefused();
      }
    }
    if (question === this.question) {
      this.options.onResult(result);
    }
  }
}
