// Confere os modulos: nome nao declarado, atribuicao a const, duplicado. Nao e checagem de estilo.
const js = require('@eslint/js');
const globals = require('globals');
module.exports = [
  {
    files: ['js/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-undef': 'error', 'no-const-assign': 'error', 'no-dupe-keys': 'error', 'no-redeclare': 'error',
      'no-import-assign': 'error', 'no-func-assign': 'error', 'no-class-assign': 'error', 'no-use-before-define': 'off',
    },
  },
];
