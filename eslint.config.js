import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const noRawColour = {
  selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b|\\brgba?\\(/]',
  message: 'Use a token from packages/tokens instead of a raw colour.',
};
const noRawText = {
  selector: 'JSXText[value=/[A-Za-z\\u0900-\\u097F]/]',
  message: 'Put text in packages/shared/i18n.',
};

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
    rules: { 'no-restricted-syntax': ['error', noRawColour, noRawText] },
  },
  {
    // Example words on the page of parts, which is never released.
    files: ['apps/{mobile,web}/src/design/**/*.tsx'],
    rules: { 'no-restricted-syntax': ['error', noRawColour] },
  },
  {
    // The check rules must run on the phone, offline.
    files: ['packages/shared/src/checks/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['node:*', '../*'] }] },
  },
);
