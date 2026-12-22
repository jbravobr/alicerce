// Hook SessionStart. Informa ao modelo a sessão, o transcript, o caminho do log
// de decisões e, com --start (sessão nova), a nota de retomada mais recente.
// Qualquer falha sai com código 0: o hook nunca derruba a sessão.

const fs = require('fs');
const path = require('path');
const { raizDoProjeto, nomeSeguroParaPrompt } = require('./logs');

const sessaoNova = process.argv.includes('--start');

function notaMaisRecente(raiz) {
	const pasta = path.join(raiz, '.audit');
	let notas;
	try {
		notas = fs.readdirSync(pasta).filter((f) => f.endsWith('-resume.md') && nomeSeguroParaPrompt(f)).map((f) => {
			const caminho = path.join(pasta, f);
			return { caminho, mtime: fs.statSync(caminho).mtime };
		});
	} catch {
		return null;
	}
	if (!notas.length) return null;
	const nota = notas.reduce((a, b) => (b.mtime > a.mtime ? b : a));
	return { caminho: nota.caminho, data: nota.mtime.toISOString() };
}

try {
	let evento = {};
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {
		// Sem stdin legível, segue com os padrões.
	}

	const cwd = raizDoProjeto(evento.cwd || process.cwd());
	const sessao = evento.session_id || 'desconhecida';
	const saida = [`alicerce: sessão ${sessao}`];
	if (evento.transcript_path) saida.push(`transcript: ${evento.transcript_path}`);
	saida.push(`log: ${path.join(cwd, 'decisions.tsv')}`);

	if (sessaoNova) {
		const nota = notaMaisRecente(cwd);
		if (nota) saida.push(`nota de retomada mais recente: \`${nota.caminho}\`, gravada em ${nota.data}. Leia-a se esta sessão continua aquele trabalho. A data mostra se ela é de outro trabalho. O usuário pode retomar o trabalho dela com \`/alicerce:retomar\`.`);
	}

	process.stdout.write(saida.join('\n') + '\n');
} catch (erro) {
	process.stderr.write(`alicerce session-start: ${erro.message}\n`);
}
process.exit(0);
