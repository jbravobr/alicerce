const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// Cada nota é um arquivo <id>.json na pasta.
function criaRepositorio(pasta) {
	const arquivo = (id) => path.join(pasta, `${id}.json`);
	const ids = (nomes) => nomes.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
	function ausente(id) {
		return Object.assign(new Error(`nota ${id} não existe`), { code: 'NOTA_AUSENTE' });
	}
	const traduz = (id) => (erro) => {
		throw erro.code === 'ENOENT' ? ausente(id) : erro;
	};
	return {
		// O job fiscal, em outro repositório, usa lerSync e listarSync até março.
		lerSync(id) {
			if (!fs.existsSync(arquivo(id))) throw ausente(id);
			return JSON.parse(fs.readFileSync(arquivo(id), 'utf8'));
		},
		listarSync: () => ids(fs.readdirSync(pasta)),
		gravarSync: (id, nota) => fs.writeFileSync(arquivo(id), JSON.stringify(nota)),
		removerSync: (id) => fs.unlinkSync(arquivo(id)),
		ler: async (id) => JSON.parse(await fs.promises.readFile(arquivo(id), 'utf8').catch(traduz(id))),
		listar: async () => ids(await fs.promises.readdir(pasta)),
		// A pasta é sincronizada: o arquivo só aparece com o nome final quando está completo.
		async gravar(id, nota) {
			const temporario = path.join(pasta, `.${randomUUID()}.tmp`);
			try {
				await fs.promises.writeFile(temporario, JSON.stringify(nota));
				await fs.promises.rename(temporario, arquivo(id));
			} catch (erro) {
				await fs.promises.rm(temporario, { force: true });
				throw erro;
			}
		},
		remover: (id) => fs.promises.unlink(arquivo(id)).catch(traduz(id)),
	};
}

module.exports = { criaRepositorio };
