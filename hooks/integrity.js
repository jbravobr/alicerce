// Hook PostToolUse de Bash e PowerShell. Garante pelo conteúdo que o log de
// decisões só cresce, seja qual for o comando: o log que deixou de começar com
// a cópia guardada antes do comando volta à cópia, e o modelo é avisado.
// Falha ao conferir um log aparece para o usuário. Sai sempre com código 0.

const fs = require('fs');
const { raizDoProjeto, restauraViolados, aviso } = require('./logs');

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch (erro) {
	process.stdout.write(JSON.stringify({ systemMessage: `alicerce integrity: entrada ilegível, o log não foi conferido depois deste comando (${erro.message})` }));
	process.exit(0);
}

let saida = null;
try {
	const resultado = restauraViolados(raizDoProjeto(evento.cwd || process.cwd()));
	const texto = aviso(resultado);
	if (resultado.restaurados.length) {
		saida = {
			decision: 'block',
			reason: `O comando alterou ou apagou linhas do log de decisões, que é só de acréscimo. O hook restaurou: ${resultado.restaurados.join(', ')}. Grave decisões novas com o script do log. Uma decisão errada recebe uma linha nova que a substitui.`,
			systemMessage: texto,
		};
	} else if (texto) saida = { systemMessage: texto };
} catch (erro) {
	saida = { systemMessage: `alicerce: não deu para conferir o log de decisões: ${erro.message}` };
}
if (saida) process.stdout.write(JSON.stringify(saida));
process.exit(0);
