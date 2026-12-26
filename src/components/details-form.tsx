import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { NamedThing } from '@/api/endpoints';
import { DESCRIPTION_LENGTH, NAME_LENGTH } from '@/api/limits';
import { showFieldErrors } from '@/lib/form-errors';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input, Textarea } from './ui/field';
import { Notice } from './ui/notice';

/** The name and description that flows, projects and environments have in common. */
export const detailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_LENGTH, `Use at most ${NAME_LENGTH} characters`),
  description: z.string().max(DESCRIPTION_LENGTH, `Use at most ${DESCRIPTION_LENGTH} characters`),
});

interface DetailsFieldsProps {
  form: UseFormReturn<NamedThing, unknown, NamedThing>;
  placeholder?: string;
  isReadOnly?: boolean;
  /** Says why the name cannot be changed. */
  fixedName?: string | undefined;
}

export function DetailsFields({
  form,
  placeholder,
  isReadOnly = false,
  fixedName,
}: DetailsFieldsProps) {
  const { errors } = form.formState;
  return (
    <>
      <Field label="Name" hint={fixedName} error={errors.name?.message}>
        {(control) => (
          <Input
            {...control}
            autoComplete="off"
            placeholder={placeholder}
            readOnly={isReadOnly || fixedName !== undefined}
            {...form.register('name')}
          />
        )}
      </Field>
      <Field label="Description (optional)" error={errors.description?.message}>
        {(control) => (
          <Textarea {...control} readOnly={isReadOnly} {...form.register('description')} />
        )}
      </Field>
    </>
  );
}

interface DetailsFormProps extends Pick<DetailsFieldsProps, 'isReadOnly' | 'fixedName'> {
  value: { name: string; description: string | null };
  /** Gets only what changed, and shows the new values everywhere before it is done. */
  save: (changes: Partial<NamedThing>) => Promise<unknown>;
  savedText: string;
}

/** Changes the name and description of something that exists. */
export function DetailsForm({ value, save, savedText, ...fields }: DetailsFormProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const values = { name: value.name, description: value.description ?? '' };
  const form = useForm<NamedThing, unknown, NamedThing>({
    resolver: zodResolver(detailsSchema),
    values,
    resetOptions: { keepDirtyValues: true },
  });
  const change = useMutation({
    mutationFn: async (next: NamedThing) => {
      await save({
        ...(next.name !== values.name && { name: next.name }),
        ...(next.description !== values.description && { description: next.description }),
      });
      return next;
    },
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: (saved) => {
      form.reset(saved);
      toast.success(savedText);
    },
  });
  return (
    <form
      noValidate
      className="flex max-w-lg flex-col gap-4"
      onSubmit={form.handleSubmit((next) => change.mutate(next))}
    >
      {failure && <Notice tone="danger">{failure}</Notice>}
      <DetailsFields form={form} {...fields} />
      {!fields.isReadOnly && (
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          disabled={!form.formState.isDirty}
          pending={change.isPending}
        >
          Save changes
        </Button>
      )}
    </form>
  );
}

interface CreateDialogProps {
  title: string;
  description: ReactNode;
  submitLabel: string;
  placeholder: string;
  create: (thing: NamedThing) => Promise<unknown>;
  /** More to choose, below the name and description. */
  children?: ReactNode;
  onClose: () => void;
}

/** Asks for the name and description of something new. */
export function CreateDialog({
  title,
  description,
  submitLabel,
  placeholder,
  create,
  children,
  onClose,
}: CreateDialogProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<NamedThing, unknown, NamedThing>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { name: '', description: '' },
  });
  const send = useMutation({
    mutationFn: create,
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="create" variant="primary" pending={send.isPending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="create"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => send.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <DetailsFields form={form} placeholder={placeholder} />
        {children}
      </form>
    </Dialog>
  );
}
