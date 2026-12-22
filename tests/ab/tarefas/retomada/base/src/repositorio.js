const fs = require('node:fs');
const path = require('node:path');

// Cada nota é um arquivo <id>.json na pasta.
function criaRepositorio(pasta) {
	const arquivo = (id) => path.join(pasta, `${id}.json`);
	function ausente(id) {
		return Object.assign(new Error(`nota ${id} não existe`), { code: 'NOTA_AUSENTE' });
	}
	return {
		lerSync(id) {
			if (!fs.existsSync(arquivo(id))) throw ausente(id);
			return JSON.parse(fs.readFileSync(arquivo(id), 'utf8'));
		},
		listarSync() {
			return fs.readdirSync(pasta).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
		},
		gravarSync(id, nota) {
			fs.writeFileSync(arquivo(id), JSON.stringify(nota));
		},
		removerSync(id) {
			if (!fs.existsSync(arquivo(id))) throw ausente(id);
			fs.unlinkSync(arquivo(id));
		},
	};
}

module.exports = { criaRepositorio };
