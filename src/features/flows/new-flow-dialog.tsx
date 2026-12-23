import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { showFieldErrors } from '@/lib/form-errors';
import { flowSchema } from './flow-form';
import { useOpenEditor } from './use-open-editor';

export function NewFlowDialog({ onClose }: { onClose: () => void }) {
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(flowSchema),
    defaultValues: { name: '', description: '' },
  });
  const open = useOpenEditor({ onError: (error) => setFailure(showFieldErrors(form, error)) });
  const { errors } = form.formState;
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="New flow"
      description="A flow describes the requests that belong together and the order they must come in."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="new-flow" variant="primary" pending={open.isPending}>
            Start building
          </Button>
        </>
      }
    >
      <form
        id="new-flow"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => {
          setFailure(null);
          open.mutate(values);
        })}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Field label="Name" error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              placeholder="Booking checkout"
              {...form.register('name')}
            />
          )}
        </Field>
        <Field label="Description (optional)" error={errors.description?.message}>
          {(control) => <Textarea {...control} {...form.register('description')} />}
        </Field>
      </form>
    </Dialog>
  );
}
