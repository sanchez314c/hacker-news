const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    files: ['main.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_|^event$' }],
      'no-undef': 'error',
      'no-console': 'off',
      'semi': ['warn', 'always'],
      'no-var': 'warn',
      'eqeqeq': ['warn', 'always'],
    },
  },
];
