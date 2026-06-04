import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import unicorn from 'eslint-plugin-unicorn';
import importPlugin from 'eslint-plugin-import';

export default tseslint.config(
  {
    ignores: ['dist/', 'node_modules/', '**/*.d.ts'],
  },
  ...tseslint.configs.recommended,
  {
    plugins: { boundaries, unicorn, import: importPlugin },
    settings: {
      'import/resolver': {
        typescript: { project: 'tsconfig.json', alwaysTryTypes: true },
        node: true,
      },
      'boundaries/elements': [
        { type: 'shared', pattern: 'src/shared/**' },
        { type: 'messaging-contract', pattern: 'src/messaging/envelope.ts' },
        { type: 'messaging', pattern: 'src/messaging/**' },
        { type: 'storage', pattern: 'src/storage/**' },
        { type: 'platform', pattern: 'src/platform/**' },
        { type: 'module', pattern: 'src/modules/*/**', capture: ['name'] },
        { type: 'entry', pattern: 'src/entry/**' },
      ],
    },
    rules: {
      'unicorn/filename-case': ['error', { case: 'kebabCase' }],
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'shared', allow: ['shared'] },
            { from: 'messaging-contract', allow: ['shared'] },
            { from: 'messaging', allow: ['shared', 'messaging-contract'] },
            { from: 'storage', allow: ['shared'] },
            { from: 'platform', allow: ['shared'] },
            {
              from: 'module',
              allow: [
                'shared',
                'storage',
                'platform',
                'messaging',
                'messaging-contract',
                ['module', { name: '${from.name}' }],
              ],
            },
            {
              from: 'entry',
              allow: ['shared', 'storage', 'platform', 'messaging', 'messaging-contract', 'module'],
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/\\.service\\.ts$/]',
          message: 'Avoid .service.ts suffix; name files by role (e.g., score-cache.ts).',
        },
      ],
      'import/order': ['error', { 'newlines-between': 'always', alphabetize: { order: 'asc' } }],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/storage/kv/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.object.object.name='chrome'][object.object.property.name='storage']",
          message:
            'Use a typed KV namespace from src/storage/kv/namespaces/ instead of raw chrome.storage.',
        },
      ],
    },
  }
);
