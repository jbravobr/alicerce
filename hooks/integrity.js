// Hook PostToolUse de Bash e PowerShell. Garante pelo conteúdo que o log de
// decisões só cresce, seja qual for o comando: o log que deixou de começar com
// a cópia guardada antes do comando volta à cópia, e o modelo é avisado.
// Qualquer falha de leitura sai com código 0.

const fs = require('fs');
const { restauraViolados } = require('./logs');

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch {
	process.exit(0);
}

try {
	const restaurados = restauraViolados(evento.cwd || process.cwd());
	if (restaurados.length) {
		process.stdout.write(JSON.stringify({
			decision: 'block',
			reason: `O comando alterou ou apagou linhas do log de decisões, que é só de acréscimo. O hook restaurou: ${restaurados.join(', ')}. Grave decisões novas com o script do log. Uma decisão errada recebe uma linha nova que a substitui.`,
			systemMessage: `alicerce: log de decisões restaurado depois de um comando (${restaurados.join(', ')}).`,
		}));
	}
} catch {
	// A checagem nunca derruba a sessão.
}
process.exit(0);
