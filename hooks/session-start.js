// Hook SessionStart. Informa ao modelo a sessão, o transcript e o estado do
// decisions.tsv do diretório de trabalho. Com --start (sessão nova), grava a
// linha `start` quando o log já tem linhas. Quem escreve a linha é o log.ps1,
// para o formato ter uma única fonte.
// Qualquer falha sai com código 0: o hook nunca derruba a sessão.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto } = require('./logs');

const LOG_PS1 = path.join(__dirname, '..', 'scripts', 'log.ps1');

try {
	let evento = {};
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {
		// Sem stdin legível, segue com os padrões.
	}

	const cwd = raizDoProjeto(evento.cwd || process.cwd());
	const sessao = evento.session_id || 'desconhecida';
	const log = path.join(cwd, 'decisions.tsv');
	const saida = [`alicerce: sessão ${sessao}`];
	if (evento.transcript_path) saida.push(`transcript: ${evento.transcript_path}`);
	saida.push(`log: ${log}`);

	let linhas = [];
	if (fs.existsSync(log)) {
		linhas = fs.readFileSync(log, 'utf8').split('\n').filter((l) => l.trim() !== '');
		if (linhas.length > 0 && linhas[0].startsWith('ts\t')) linhas = linhas.slice(1);
	}

	if (linhas.length === 0) {
		saida.push(`decisions.tsv: sem linhas em ${cwd}. A primeira decisão registrada cria o log.`);
	} else {
		const primeira = linhas[0].split('\t')[0];
		const ultima = linhas[linhas.length - 1].split('\t')[0];
		saida.push(`decisions.tsv: ${linhas.length} linhas, de ${primeira} a ${ultima}.`);

		// Sem session_id não há execução a delimitar.
		if (process.argv.includes('--start') && evento.session_id) {
			execFileSync('pwsh', [
				'-NoProfile', '-File', LOG_PS1, log, 'start',
				`sessão nova; as linhas de ${primeira} a ${ultima} não são desta sessão`,
				'delimitar o que esta sessão escreveu',
				`sessão ${sessao}`,
				'iniciada',
			], { stdio: 'ignore', timeout: 20000 });
			saida.push('O hook gravou a linha `start` desta sessão. Não grave outra agora.');
		}
	}

	process.stdout.write(saida.join('\n') + '\n');
} catch (erro) {
	process.stderr.write(`alicerce session-start: ${erro.message}\n`);
}
process.exit(0);
