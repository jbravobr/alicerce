// O Claude Code usa o stdout de um PreCompact que sai com 0 sem bloquear como
// instrução extra para o resumo da compactação.

const fs = require('fs');
const path = require('path');
const { raizDoProjeto, logsDe, nomeSeguroParaPrompt } = require('./logs');

try {
	let evento = {};
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {}

	const raiz = raizDoProjeto(evento.cwd || process.cwd());
	const logs = logsDe(raiz).filter(nomeSeguroParaPrompt);
	const linhas = [
		'Instruções do alicerce para este resumo. Preserve, com caminhos, nomes e valores exatos:',
		'- o objetivo do usuário, nas palavras dele, e cada diretiva posterior dele;',
		'- a condição de saída da tarefa e o estado atual dela;',
		'- cada arquivo editado e, para cada um, se a mudança foi verificada e como;',
		'- as decisões e as pendências que ainda não estão no log de decisões;',
		'- o próximo passo concreto.',
		`Log de decisões: ${(logs.length ? logs : [path.join(raiz, 'decisions.tsv')]).map((f) => `\`${f}\``).join(', ')}`,
	];
	if (evento.transcript_path) linhas.push(`Transcript desta sessão: ${evento.transcript_path}`);
	linhas.push('Não copie para o resumo saídas de ferramenta, diffs nem conteúdo de arquivo. O que está em disco se relê pelo caminho.');

	process.stdout.write(linhas.join('\n') + '\n');
} catch (erro) {
	process.stderr.write(`alicerce pre-compact: ${erro.message}\n`);
}
process.exit(0);
