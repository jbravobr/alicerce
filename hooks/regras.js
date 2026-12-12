// Hook SessionStart e SubagentStart. Entrega uma parte das regras do alicerce,
// que um plugin não pode carregar como CLAUDE.md. Cada saída de hook tem teto de
// 10.000 caracteres, por isso as regras vêm em partes.

const fs = require('fs');
const path = require('path');
const { PRINCIPAL } = require('../scripts/fechamento');

const RAIZ = path.resolve(__dirname, '..');
const PARTES = {
	'sessao-1': ['regras/sessao-1.md'],
	'sessao-2': ['regras/sessao-2.md'],
	'sessao-3': ['regras/fechamento.md'],
	'subagente-1': ['regras/sessao-1.md'],
	'subagente-2': ['worker.md', 'regras/sessao-2.md'],
	'subagente-3': ['regras/gravidade.md', 'regras/fechamento.md'],
};

const parte = process.argv[2];
try {
	let evento = {};
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {}
	const arquivos = PARTES[parte];
	if (!arquivos) throw new Error(`parte desconhecida: ${parte}`);
	const marcas = { '<ALICERCE>': RAIZ.replace(/\\/g, '/'), '<SESSAO>': evento.session_id, '<AGENTE>': parte.startsWith('subagente') ? evento.agent_id : PRINCIPAL };
	const texto = Object.entries(marcas).reduce(
		(t, [marca, valor]) => (valor ? t.split(marca).join(valor) : t),
		arquivos.map((f) => fs.readFileSync(path.join(RAIZ, f), 'utf8')).join('\n'),
	);
	if (parte.startsWith('subagente')) {
		process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: texto } }));
	} else {
		process.stdout.write(texto);
	}
} catch (erro) {
	process.stdout.write(JSON.stringify({ systemMessage: `alicerce regras: a parte ${parte} não foi entregue (${erro.message})` }));
}
process.exit(0);
