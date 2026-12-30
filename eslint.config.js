import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'dist-e2e/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      '.paperclip/',
      '.paperclip-runs/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    // Regex groups and checked list indexes are typed `T | undefined` (noUncheckedIndexedAccess);
    // in the content parser and build plugin the shape is known from the pattern.
    files: [
      'src/core/markdown*.ts',
      'src/core/book*.ts',
      'src/core/readpage*.ts',
      'tools/**/*.ts',
    ],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
