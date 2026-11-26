// Hook SessionStart e SubagentStart. Entrega uma parte das regras do alicerce,
// que um plugin não pode carregar como CLAUDE.md. Cada saída de hook tem teto de
// 10.000 caracteres, por isso as regras vêm em partes.
// Uso: node regras.js <parte>
//   sessao-1, sessao-2         na sessão principal: texto simples no stdout
//   subagente-1, subagente-2   em todo subagente: additionalContext
// O marcador <ALICERCE> vira a raiz do plugin, que muda a cada versão instalada.

const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const PARTES = {
	'sessao-1': ['regras/sessao-1.md'],
	'sessao-2': ['regras/sessao-2.md'],
	'subagente-1': ['regras/sessao-1.md'],
	'subagente-2': ['worker.md', 'regras/sessao-2.md'],
};

const parte = process.argv[2];
try {
	const arquivos = PARTES[parte];
	if (!arquivos) throw new Error(`parte desconhecida: ${parte}`);
	const texto = arquivos
		.map((f) => fs.readFileSync(path.join(RAIZ, f), 'utf8'))
		.join('\n')
		.split('<ALICERCE>')
		.join(RAIZ.replace(/\\/g, '/'));
	if (parte.startsWith('subagente')) {
		process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: texto } }));
	} else {
		process.stdout.write(texto);
	}
} catch (erro) {
	process.stdout.write(JSON.stringify({ systemMessage: `alicerce regras: a parte ${parte} não foi entregue (${erro.message})` }));
}
process.exit(0);
