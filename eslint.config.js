import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const TAILWIND_COLORS =
  'black|white|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone';
/** Tailwind's own palette, such as `text-red-600`, and colors written out, such as `#b3261e`. */
const OTHER_COLOR = [
  `(?:^|[\\s:!])[a-z]+(?:-[a-z]+)?-(?:${TAILWIND_COLORS})(?:-\\d+)?(?![\\w-])`,
  '#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?!\\w)',
  '\\b(?:rgb|rgba|hsl|hsla|oklch)\\(',
].join('|');
const colorsFromTokens = [
  `Literal[value=/${OTHER_COLOR}/]`,
  `TemplateElement[value.raw=/${OTHER_COLOR}/]`,
].map((selector) => ({
  selector,
  message: 'Use a color token from src/styles.css, so that both themes work.',
}));
/** Elements that each system or browser draws in its own way, or that need our styles. */
const sharedPartsInsteadOf = (elements) => ({
  selector: `JSXOpeningElement[name.name=/^(?:${elements})$/]`,
  message: 'Use the shared part from src/components/ui. CONTRIBUTING.md says which one.',
});

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'src/api/schema.gen.ts'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [jsxA11y.flatConfigs.strict],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Set close to the largest code there is. Split code that reaches a limit, do not raise it.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 150, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 18],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...colorsFromTokens,
        sharedPartsInsteadOf('select|datalist|input|textarea|table'),
      ],
    },
  },
  {
    // The shared parts themselves. They may not fall back to the lists of the system either.
    files: ['src/components/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...colorsFromTokens,
        sharedPartsInsteadOf('select|datalist'),
      ],
    },
  },
  {
    files: ['*.{js,cjs}', 'public/*.js', '.github/scripts/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  prettier,
);
