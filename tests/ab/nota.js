// Corrige uma solução com os casos ocultos da tarefa.
// Uso: node tests/ab/nota.js <tarefa> <raiz da solução>        Imprime { caso: true | mensagem }.
const path = require('path');

// A solução pode escrever no stdout, que é da nota.
console.log = console.error;

async function corrige(tarefa, raiz) {
	let casos;
	try {
		casos = require(path.join(__dirname, 'tarefas', tarefa, 'oculto.js'))(path.resolve(raiz).replace(/\\/g, '/'));
	} catch (erro) {
		return { carrega: erro.message.split('\n')[0] };
	}
	const nota = {};
	for (const [nome, caso] of Object.entries(casos)) {
		try {
			await caso();
			nota[nome] = true;
		} catch (erro) {
			nota[nome] = String(erro?.message ?? erro).split('\n')[0].slice(0, 160) || 'falhou';
		}
	}
	return nota;
}

if (require.main === module) {
	corrige(process.argv[2], process.argv[3]).then((nota) => {
		process.stdout.write(JSON.stringify(nota), () => process.exit(0));
	});
}
