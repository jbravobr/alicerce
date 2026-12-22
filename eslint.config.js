const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
	{ ignores: ['tests/ab/tarefas/**'] },
	js.configs.recommended,
	{
		languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: globals.node },
		rules: {
			'no-empty': ['error', { allowEmptyCatch: true }],
			eqeqeq: 'error',
			'no-var': 'error',
			'prefer-const': 'error',
		},
	},
];
