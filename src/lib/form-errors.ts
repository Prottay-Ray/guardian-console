import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { ApiError, failureText } from '@/api/errors';

/**
 * Shows the server's field messages next to their fields. Returns the text for everything that has
 * no field in this form, or null when there is none.
 */
export function showFieldErrors<T extends FieldValues>(
  form: UseFormReturn<T, unknown, T>,
  error: unknown,
): string | null {
  const known = Object.keys(form.getValues());
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : [];
  const shown = fieldErrors.filter((it) => known.includes(it.field));
  shown.forEach((it) => form.setError(it.field as FieldPath<T>, { message: it.message }));
  return shown.length > 0 && shown.length === fieldErrors.length ? null : failureText(error);
}
