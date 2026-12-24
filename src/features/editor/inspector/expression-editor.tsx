import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useRef } from 'react';
import { CopyButton } from '@/components/ui/copy-button';
import {
  REQUEST_FIELDS,
  RESPONSE_FIELDS,
  VARIABLES,
  type ExpressionKind,
} from '@/features/flow-graph';

const cel = StreamLanguage.define<null>({
  startState: () => null,
  token(stream) {
    if (stream.eatSpace()) {
      return null;
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?|^'(?:[^'\\]|\\.)*'?/)) {
      return 'string';
    }
    if (stream.match(/^\d+(?:\.\d+)?/)) {
      return 'number';
    }
    if (stream.match(/^(?:true|false|null|in)\b/)) {
      return 'keyword';
    }
    if (stream.match(/^(?:request|response|context)\b/)) {
      return 'variableName';
    }
    if (stream.match(/^[A-Za-z_]\w*/)) {
      return null;
    }
    stream.next();
    return 'operator';
  },
});

const colors = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.string, color: 'var(--success)' },
    { tag: tags.number, color: 'var(--warning)' },
    { tag: tags.keyword, color: 'var(--warning)' },
    { tag: tags.variableName, color: 'var(--accent)' },
    { tag: tags.operator, color: 'var(--muted)' },
  ]),
);

const theme = EditorView.theme({
  '&': {
    border: '1px solid var(--line-strong)',
    borderRadius: '6px',
    backgroundColor: 'var(--surface)',
    color: 'var(--ink)',
    fontSize: '12px',
  },
  '&.cm-focused': { outline: '2px solid var(--accent)', outlineOffset: '2px' },
  // It is as tall as the form it takes the place of, so that nothing below it moves.
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: '20px',
    maxHeight: 'max(12rem, var(--form-height, 0px))',
  },
  '.cm-content': {
    padding: '6px 0',
    minHeight: 'max(72px, calc(var(--form-height, 0px) - 2px))',
    caretColor: 'var(--ink)',
  },
  // The copy button is in the corner on the right.
  '.cm-line': { padding: '0 32px 0 10px' },
  '.cm-placeholder': { color: 'var(--muted)' },
  '.cm-tooltip': {
    border: '1px solid var(--line)',
    borderRadius: '6px',
    backgroundColor: 'var(--surface)',
    color: 'var(--ink)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { minWidth: '8rem', fontFamily: 'var(--font-mono)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 8px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--ink)',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--accent-soft)',
  },
});

const FIELDS: Record<string, readonly string[]> = {
  request: REQUEST_FIELDS,
  response: RESPONSE_FIELDS,
};

/** Offers only what the server accepts in this field. */
function completionsFor(kind: ExpressionKind) {
  return (context: CompletionContext): CompletionResult | null => {
    const member = context.matchBefore(/\b(?:request|response)\.\w*/);
    if (member) {
      const [variable = ''] = member.text.split('.');
      const fields = (VARIABLES[kind] as readonly string[]).includes(variable)
        ? (FIELDS[variable] ?? [])
        : [];
      return {
        from: member.from + variable.length + 1,
        options: fields.map((label) => ({ label, type: 'property' })),
      };
    }
    const word = context.matchBefore(/(?<![.\w])\w+/);
    if (!word && !context.explicit) {
      return null;
    }
    return {
      from: word?.from ?? context.pos,
      options: VARIABLES[kind].map((label) => ({ label, type: 'variable' })),
    };
  };
}

interface ExpressionEditorProps {
  kind: ExpressionKind;
  label: string;
  value: string;
  onChange: (value: string) => void;
  example: string;
  isReadOnly: boolean;
}

export function ExpressionEditor({
  kind,
  label,
  value,
  onChange,
  example,
  isReadOnly,
}: ExpressionEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef({ onChange, value });
  useEffect(() => {
    latest.current = { onChange, value };
  });

  useEffect(() => {
    if (!host.current) {
      return;
    }
    const created = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          history(),
          closeBrackets(),
          autocompletion({ override: [completionsFor(kind)], icons: false }),
          // Tab is left out on purpose, so that it always moves to the next field.
          keymap.of([
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          cel,
          colors,
          theme,
          placeholder(example),
          EditorView.lineWrapping,
          EditorState.readOnly.of(isReadOnly),
          EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' }),
          EditorView.updateListener.of((update) => {
            const text = update.state.doc.toString();
            if (update.docChanged && text !== latest.current.value) {
              latest.current.onChange(text);
            }
          }),
        ],
      }),
    });
    view.current = created;
    return () => {
      view.current = null;
      created.destroy();
    };
  }, [kind, label, example, isReadOnly]);

  // The expression changed outside this editor, for example through undo.
  useEffect(() => {
    const current = view.current;
    if (current && current.state.doc.toString() !== value) {
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
    }
  }, [value]);

  return (
    <div className="relative">
      <div ref={host} />
      {value !== '' && (
        <CopyButton
          aria-label={`Copy the ${label.toLowerCase()}`}
          getText={() => value}
          className="absolute top-1 right-1"
        />
      )}
    </div>
  );
}
