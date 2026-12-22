const { criaRepositorio } = require('./repositorio');
const { criaServico } = require('./servico');

// Uso: node src/cli.js <pasta> <cria|conclui|apaga|pendentes> [id] [título]
const [pasta, acao, id, titulo] = process.argv.slice(2);
const servico = criaServico(criaRepositorio(pasta));
try {
	const saida = servico[acao](id, titulo);
	console.log(acao === 'pendentes' ? saida.join('\n') : `${acao}: ${id}`);
} catch (erro) {
	console.error(erro.code === 'NOTA_AUSENTE' ? `erro: ${erro.message}` : erro);
	process.exitCode = 1;
}
