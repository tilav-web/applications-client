import js from '@eslint/js';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Xom holat/neytral palitra: `text-emerald-600`, `dark:bg-rose-500/10`, `text-slate-500`, `bg-blue-600` … */
const STATUS_PALETTE_RE =
  '/(^|[\\s:"\'`])(bg|text|border(-[lrtbxyse])?|ring|fill|stroke|from|to|via|outline|divide|shadow|accent|decoration|caret|placeholder)-(emerald|green|amber|rose|red|slate|gray|zinc|neutral|blue)-[0-9]{2,3}/';
const STATUS_PALETTE_MSG =
  "Xom holat rangi o'rniga semantik token ishlating: text-success / bg-warning/10 / border-danger/30, text-muted-foreground / border-border / bg-muted, bg-primary / text-info (+ *-foreground to'liq fonda).";

export default defineConfig([
  globalIgnores(['dist', 'node_modules', 'src/lib/e3d/vendor']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      prettierRecommended,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      'react-hooks/set-state-in-effect': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
      // Holat ranglari faqat semantik tokenlar orqali: text-success, bg-danger/10, border-warning/30 …
      // (lib/theme/build-theme.ts har qanday fon uchun kontrastni kafolatlaydi)
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=${STATUS_PALETTE_RE}]`,
          message: STATUS_PALETTE_MSG,
        },
        {
          selector: `TemplateElement[value.raw=${STATUS_PALETTE_RE}]`,
          message: STATUS_PALETTE_MSG,
        },
      ],
    },
  },
  {
    // Ataylab aniq rang: hodim tanlaydigan qator ranglari, mavzu generatori, testlar
    files: [
      'src/lib/theme/**',
      'src/components/applications/row-color-config.ts',
      // Word uslubidagi muharrir o'zining yorug'/qorong'i ko'rinishiga ega
      'src/components/documents/document-editor-modal.tsx',
      '**/*.test.{ts,tsx}',
    ],
    rules: { 'no-restricted-syntax': 'off' },
  },
]);
