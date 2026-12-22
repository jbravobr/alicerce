const { criaRepositorio } = require('./repositorio');
const { criaServico } = require('./servico');

// Uso: node src/cli.js <pasta> <cria|conclui|apaga|renomeia|pendentes> [id] [título ou id novo]
async function principal([pasta, acao, id, extra]) {
	const servico = criaServico(criaRepositorio(pasta));
	try {
		const saida = await servico[acao](id, extra);
		console.log(acao === 'pendentes' ? saida.join('\n') : `${acao}: ${id}`);
	} catch (erro) {
		console.error(['NOTA_AUSENTE', 'NOTA_EXISTE'].includes(erro.code) ? `erro: ${erro.message}` : erro);
		process.exitCode = 1;
	}
}

principal(process.argv.slice(2));
