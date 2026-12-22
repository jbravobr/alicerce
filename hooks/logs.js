// Onde fica a raiz de um projeto e os logs de decisões dele.

const fs = require('fs');
const path = require('path');

// A raiz do projeto é a pasta mais próxima, subindo a partir de cwd, que tem
// .git (pasta num repositório, arquivo numa worktree). Fora de um repositório,
// é a própria cwd.
function raizDoProjeto(cwd) {
	let pasta = path.resolve(cwd);
	for (;;) {
		if (fs.existsSync(path.join(pasta, '.git'))) return pasta;
		const acima = path.dirname(pasta);
		if (acima === pasta) return path.resolve(cwd);
		pasta = acima;
	}
}

function logsDe(raiz) {
	const lista = [path.join(raiz, 'decisions.tsv')];
	const audit = path.join(raiz, '.audit');
	try {
		for (const f of fs.readdirSync(audit)) if (f.endsWith('.tsv')) lista.push(path.join(audit, f));
	} catch {
		// Sem .audit, só o decisions.tsv.
	}
	return lista.filter((f) => {
		try {
			return fs.statSync(f).isFile();
		} catch {
			return false;
		}
	});
}

// O nome de um arquivo de .audit/ entra no contexto do modelo. Só letra, dígito,
// ponto, hífen e sublinhado: sem espaço nem pontuação, o nome não forma frase.
const NOME_SEGURO = /^[\p{L}\p{N}._-]+$/u;
function nomeSeguroParaPrompt(caminho) {
	return NOME_SEGURO.test(path.basename(caminho));
}

module.exports = { raizDoProjeto, logsDe, nomeSeguroParaPrompt };
