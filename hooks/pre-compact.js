// Hook PreCompact. Quando um PreCompact sai com 0 sem bloquear, o Claude Code
// usa o stdout dele como instrução para o resumo da compactação. Este hook pede
// que o resumo guarde o que o trabalho precisa para seguir e aponta o log de
// decisões e o transcript pelo caminho, para o que está em disco ser relido em
// vez de resumido.
// Nunca bloqueia: bloquear a compactação que recupera de um erro de limite de
// contexto faz a requisição falhar. Qualquer falha sai com 0 e sem saída, e a
// compactação segue com o resumo padrão.

const fs = require('fs');
const path = require('path');
const { raizDoProjeto, logsDe } = require('./logs');

try {
	let evento = {};
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch {
		// Sem stdin legível, segue com os padrões.
	}

	const raiz = raizDoProjeto(evento.cwd || process.cwd());
	// O nome entra no resumo: nome com caractere de controle, como uma quebra de
	// linha, injetaria texto. Fica de fora.
	const logs = logsDe(raiz).filter((f) => !/[\x00-\x1f\x7f]/.test(f));
	const linhas = [
		'Instruções do alicerce para este resumo. Preserve, com caminhos, nomes e valores exatos:',
		'- o objetivo do usuário, nas palavras dele, e cada diretiva posterior dele;',
		'- a condição de saída da tarefa e o estado atual dela;',
		'- cada arquivo editado e, para cada um, se a mudança foi verificada e como;',
		'- as decisões e as pendências que ainda não estão no log de decisões;',
		'- o próximo passo concreto.',
		`Log de decisões: ${(logs.length ? logs : [path.join(raiz, 'decisions.tsv')]).join(', ')}`,
	];
	if (evento.transcript_path) linhas.push(`Transcript desta sessão: ${evento.transcript_path}`);
	linhas.push('Não copie para o resumo saídas de ferramenta, diffs nem conteúdo de arquivo. O que está em disco se relê pelo caminho.');

	const doUsuario = String(evento.custom_instructions || '').trim();
	if (doUsuario) linhas.push('', `Instruções do usuário para este resumo, que têm prioridade sobre as de cima: ${doUsuario}`);

	process.stdout.write(linhas.join('\n') + '\n');
} catch (erro) {
	process.stderr.write(`alicerce pre-compact: ${erro.message}\n`);
}
process.exit(0);
