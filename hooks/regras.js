// Hook SessionStart e SubagentStart. Entrega as regras do alicerce, que um plugin
// não pode carregar como CLAUDE.md. O subagente recebe também o worker.md.

const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const ARQUIVOS = { SessionStart: ['regras/regras.md'], SubagentStart: ['worker.md', 'regras/regras.md'] };

try {
	const { hook_event_name: hookEventName } = JSON.parse(fs.readFileSync(0, 'utf8'));
	const additionalContext = ARQUIVOS[hookEventName]
		.map((f) => fs.readFileSync(path.join(RAIZ, f), 'utf8'))
		.join('\n')
		.replaceAll('<ALICERCE>', RAIZ.replace(/\\/g, '/'));
	process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
} catch (erro) {
	process.stdout.write(JSON.stringify({ systemMessage: `alicerce regras: as regras não foram entregues (${erro.message})` }));
}
