import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

const DATA_FACADE_RESTRICTED_PATTERNS = [
  {
    group: ['**/lib/supabase', '**/lib/supabase.ts'],
    message:
      'Ne jamais importer supabase directement depuis une page, un composant ou un hook : passe par src/services/dataService.ts (parité Mode Démo / Supabase).',
  },
  {
    group: ['**/services/repositories', '**/services/repositories/*'],
    message:
      'Utilise la façade src/services/dataService.ts au lieu d’importer un repository directement.',
  },
];

const RECHARTS_RESTRICTED_PATH = {
  name: 'recharts',
  message:
    'recharts doit rester isolé dans les composants lazy-loadés (SessionRecapCharts / SessionComparator) pour préserver le budget PWA.',
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dev-dist',
      'coverage',
      '.agents',
      'playwright-report',
      'test-results',
      'supabase/functions',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Async data-fetching callbacks inside useEffect are standard across pages in this app
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/purity': 'warn',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['useAuth'] },
      ],
    },
  },
  // Frontière 1 : isoler recharts dans ses 2 composants lazy-loadés sur tout src/
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/SessionRecapCharts.tsx', 'src/components/SessionComparator.tsx'],
    rules: {
      'no-restricted-imports': ['error', { paths: [RECHARTS_RESTRICTED_PATH] }],
    },
  },
  // Frontière 2 : pages, composants (hors charts) et hooks ne doivent importer ni supabase, ni repositories, ni recharts
  {
    files: ['src/pages/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
    ignores: ['src/components/SessionRecapCharts.tsx', 'src/components/SessionComparator.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [RECHARTS_RESTRICTED_PATH],
          patterns: DATA_FACADE_RESTRICTED_PATTERNS,
        },
      ],
    },
  },
  // Frontière 2b : les 2 composants charts autorisent recharts mais restent soumis à la façade dataService
  {
    files: ['src/components/SessionRecapCharts.tsx', 'src/components/SessionComparator.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: DATA_FACADE_RESTRICTED_PATTERNS,
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
    },
  },
  {
    files: ['playwright.config.ts', 'e2e/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      // Playwright fixture callback parameter is conventionally named `use`
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  eslintConfigPrettier,
);
