// ESLint flat config (ESLint 9+/10) for the backend: src/, scripts/, shared/, and config files.
// The React client in client/ has its own toolchain and is out of scope here.
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import pluginSecurity from 'eslint-plugin-security';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/', 'coverage/', 'logs/', 'client/', 'playwright-report/', 'test-results/', 'blob-report/', 'playwright-report-live/', 'test-results-live/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  // Security static analysis (Lab 10). Findings are triaged in docs/security-audit.md.
  pluginSecurity.configs.recommended,
  {
    rules: {
      // Allow intentionally unused names when prefixed with _, e.g. Express's (err, _req, res, _next).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
);
