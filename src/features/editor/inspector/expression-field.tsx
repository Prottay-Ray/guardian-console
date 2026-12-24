import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { LIMITS, type ExpressionKind } from '@/features/flow-graph';
import { useEditorState } from '../editor-context';
import { ExpressionEditor } from './expression-editor';
import { FieldBlock } from './field-issues';

type Mode = 'form' | 'expression';

interface ExpressionFieldProps {
  kind: ExpressionKind;
  stageKey: string;
  field: string;
  label: string;
  hint?: ReactNode;
  value: string | null;
  onChange: (value: string | null) => void;
  /** False for an expression that the form cannot show without changing it. */
  fitsForm: (source: string) => boolean;
  example: string;
  children: ReactNode;
}

/** An expression with two views. The form is the default when it shows the expression exactly. */
export function ExpressionField({
  kind,
  stageKey,
  field,
  label,
  hint,
  value,
  onChange,
  fitsForm,
  example,
  children,
}: ExpressionFieldProps) {
  const isReadOnly = useEditorState((state) => state.isReadOnly);
  const canUseForm = value === null || fitsForm(value);
  const [mode, setMode] = useState<Mode>('form');
  const form = useRef<HTMLDivElement>(null);
  /** How tall the form was, for the text field to take up the same place. */
  const [formHeight, setFormHeight] = useState(0);
  // It stays an expression until the form is chosen again. Otherwise the text field would vanish
  // while someone types, as soon as the text happens to fit the form.
  if (mode === 'form' && !canUseForm) {
    setMode('expression');
  }
  const length = value?.length ?? 0;
  return (
    <FieldBlock stageKey={stageKey} fields={[field]}>
      <div className="flex items-center gap-2">
        <h4 className="min-w-0 flex-1 font-medium">{label}</h4>
        <Segmented
          label={`${label}: how to edit it`}
          value={mode}
          options={[
            { value: 'form', label: 'Form' },
            { value: 'expression', label: 'Expression' },
          ]}
          onChange={(next) => {
            setFormHeight(form.current?.offsetHeight ?? formHeight);
            setMode(next);
          }}
          disabled={!canUseForm}
        />
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {mode === 'form' ? (
        <div ref={form} className="flex min-h-18.5 flex-col gap-1.5">
          {children}
        </div>
      ) : (
        <div
          className="flex flex-col gap-1.5"
          style={{ '--form-height': `${formHeight}px` } as CSSProperties}
        >
          <ExpressionEditor
            kind={kind}
            label={`${label} expression`}
            value={value ?? ''}
            onChange={(next) => onChange(next.trim() ? next : null)}
            example={example}
            isReadOnly={isReadOnly}
          />
          {!canUseForm && (
            <p className="text-xs text-muted">
              The form cannot show this expression, so it stays as you wrote it.
            </p>
          )}
          {length > LIMITS.expressionLength && (
            <p role="alert" className="text-xs text-danger">
              {length} characters. The limit is {LIMITS.expressionLength}.
            </p>
          )}
        </div>
      )}
    </FieldBlock>
  );
}
