import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const noRawColour = {
  selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b|\\brgba?\\(/]',
  message: 'Use a token from packages/tokens instead of a raw colour.',
};
const noNamedColour = {
  selector:
    ':matches(Property[key.name=/^(fill|stroke|background)$|[cC]olor$/], JSXAttribute[name.name=/^(fill|stroke|ink)$|[cC]olor$/]) > Literal[value=/^(white|black|gr[ae]y|silver|red|green|blue|yellow|orange|purple|violet|brown|gold|navy|teal|cyan|magenta|lime|maroon|olive|beige|ivory|crimson|indigo|(light|dark|medium|deep|hot)[a-z]+)$/i]',
  message: noRawColour.message,
};
const noColourInTemplate = {
  selector: 'TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b|\\brgba?\\(/]',
  message: noRawColour.message,
};
const colours = [noRawColour, noNamedColour, noColourInTemplate];
const noRawText = {
  selector: 'JSXText[value=/[A-Za-z\\u0900-\\u097F]/]',
  message: 'Put text in packages/shared/i18n.',
};
// Words, also inside a condition such as {open ? 'Yes' : 'No'} or a template.
const branch = ':matches(ConditionalExpression, LogicalExpression)';
const wordsIn = (place) => ({
  selector: ['', `${branch} > `, `${branch} > ${branch} > `]
    .flatMap((path) => [
      `${place} > ${path}Literal[value=/[A-Za-z\\u0900-\\u097F]/]`,
      `${place} > ${path}TemplateLiteral > TemplateElement[value.raw=/[A-Za-z\\u0900-\\u097F]/]`,
    ])
    .join(', '),
  message: noRawText.message,
});
const textProp =
  'JSXAttribute[name.name=/^(aria-label|aria-valuetext|accessibilityLabel|accessibilityHint|placeholder|title|alt|label|text)$/]';
const noTextInBraces = wordsIn(':matches(JSXElement, JSXFragment) > JSXExpressionContainer');
const noTextInProps = wordsIn(`:matches(${textProp}, ${textProp} > JSXExpressionContainer)`);

export default tseslint.config(
  {
    ignores: [
      '**/dist/',
      '**/dist-web/',
      '**/out/',
      '**/.next/',
      '**/.expo/',
      '**/*.d.ts',
      'apps/mobile/{android,ios}/',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['apps/{mobile,web}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...colours, noRawText, noTextInBraces, noTextInProps],
    },
  },
  {
    // Example words on the page of parts, which is never released, and in tests.
    files: ['apps/{mobile,web}/src/design/**/*.tsx', 'apps/**/*.test.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...colours] },
  },
  {
    // The check rules must run on the phone, offline.
    files: ['packages/shared/src/checks/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^(?!\\./(?!.*\\.\\.))', message: 'Checks may only use files beside them.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['fetch', 'XMLHttpRequest', 'WebSocket', 'process', 'Deno', 'globalThis', 'require'],
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'Checks may only use files beside them.' },
      ],
    },
  },
);
