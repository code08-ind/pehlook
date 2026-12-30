import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const noRawColour = {
  selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b|\\brgba?\\(/]',
  message: 'Use a design-system token instead of a raw colour.',
};
const noRawText = {
  selector: 'JSXText[value=/[A-Za-z\\u0900-\\u097F]/]',
  message: 'Put text in packages/i18n.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/',
      '**/.next/',
      '**/.expo/',
      '**/*.d.ts',
      'packages/api-client/src/schema.ts',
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
    files: [
      'apps/{mobile,web}/**/*.{ts,tsx}',
      'packages/design-system/src/{web,native}/**/*.{ts,tsx}',
    ],
    rules: { 'no-restricted-syntax': ['error', noRawColour, noRawText] },
  },
  {
    // The check rules must run on the phone, offline.
    files: ['packages/check-engine/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['node:*', '@pehlook/*'] }] },
  },
);
