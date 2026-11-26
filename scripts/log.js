// Acrescenta uma linha bem formada a um log de decisões (TSV).
// Uso: node log.js <logfile> <fase> <decisão> <porquê> <evidência> <resultado>
// Porte de um script de terceiros sob licença MIT. Ver ../LICENSE-MIT.

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.length !== 6) {
	process.stderr.write('uso: log.js <logfile> <fase> <decisão> <porquê> <evidência> <resultado>\n');
	process.exit(1);
}

const log = path.resolve(args[0]);
fs.mkdirSync(path.dirname(log), { recursive: true });

// Sempre acrescenta, nunca trunca. Se o teste falhar para um log que existe,
// o custo é uma linha de cabeçalho a mais, não as linhas do log.
const vazio = !fs.existsSync(log) || fs.statSync(log).size === 0;
if (vazio) fs.appendFileSync(log, 'ts\tphase\tdecision\twhy\tevidence\tresult\n', 'utf8');

// Tira tab, quebra de linha e CR para a célula ficar em uma linha. Prefixa com
// aspa simples a célula que uma planilha leria como fórmula (=, +, -, @):
// a evidência pode vir de texto gerado ou de terceiros.
function limpa(valor) {
	const v = String(valor).replace(/[\t\n\r]/g, ' ');
	return /^[=+\-@]/.test(v) ? `'${v}` : v;
}

const ts = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
fs.appendFileSync(log, [ts, ...args.slice(1).map(limpa)].join('\t') + '\n', 'utf8');
