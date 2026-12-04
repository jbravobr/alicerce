const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CATEGORIAS = ['nao-fez', 'deduziu', 'pulou'];
const PRINCIPAL = 'principal';

function arquivoDoFechamento(cwd) {
	let raiz = path.resolve(cwd);
	try {
		raiz = path.dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8', stdio: 'pipe', timeout: 3000 }).trim());
	} catch {}
	return path.join(raiz, '.audit', 'fechamento.jsonl');
}

function grava(arquivo, { sessao, agente, categoria, item, motivo }) {
	fs.mkdirSync(path.dirname(arquivo), { recursive: true });
	fs.appendFileSync(arquivo, `${JSON.stringify({ ts: new Date().toISOString(), sessao, agente, categoria, item, motivo })}\n`, 'utf8');
}

if (require.main === module) {
	const [sessao, agente, categoria, item, motivo] = process.argv.slice(2);
	if (process.argv.length !== 7 || !CATEGORIAS.includes(categoria) || ![sessao, agente, item].every((v) => v.trim())) {
		process.stderr.write(`uso: fechamento.js <sessao> <agente> <${CATEGORIAS.join('|')}> <item> <motivo>\n`);
		process.exit(1);
	}
	grava(arquivoDoFechamento(process.cwd()), { sessao, agente, categoria, item, motivo });
}

module.exports = { CATEGORIAS, PRINCIPAL, arquivoDoFechamento, grava };
