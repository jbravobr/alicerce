// Onde ficam os logs de decisões de um projeto e a cópia de cada um.
// A cópia é o estado do log antes de um comando de shell. O log só cresce:
// depois do comando, ele precisa começar com a cópia.
// Cada log é tratado em separado: a falha em um não impede os outros, e toda
// falha volta em `erros` para o hook relatar.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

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

function pastaDasCopias(raiz) {
	const chave = crypto.createHash('sha1').update(path.resolve(raiz).toLowerCase()).digest('hex').slice(0, 16);
	return path.join(os.tmpdir(), 'alicerce-copias', chave);
}

// O nome de uma cópia é o caminho do log relativo ao projeto, e só pode ser um log.
const NOME_DE_LOG = /^(?:decisions\.tsv|\.audit[\\/][^\\/]+\.tsv)$/i;

// Confere cada log contra a cópia e restaura o que deixou de começar com ela.
// `falhou` lista os logs que estão diferentes da cópia e não voltaram a ela.
function restauraViolados(raiz) {
	const resultado = { restaurados: [], erros: [], falhou: new Set() };
	const pasta = pastaDasCopias(raiz);
	let nomes = [];
	try {
		nomes = fs.readdirSync(pasta);
	} catch {
		return resultado;
	}
	for (const nome of nomes) {
		let log = null;
		try {
			const relativo = decodeURIComponent(nome);
			if (!NOME_DE_LOG.test(relativo)) {
				resultado.erros.push(`${nome}: nome fora do padrão, ignorado`);
				continue;
			}
			log = path.join(raiz, relativo);
			const copia = fs.readFileSync(path.join(pasta, nome));
			const atual = fs.existsSync(log) ? fs.readFileSync(log) : null;
			if (atual && atual.length >= copia.length && atual.subarray(0, copia.length).equals(copia)) continue;
			fs.mkdirSync(path.dirname(log), { recursive: true });
			fs.writeFileSync(log, copia);
			resultado.restaurados.push(log);
		} catch (erro) {
			if (log) resultado.falhou.add(path.resolve(log));
			resultado.erros.push(`${nome}: ${erro.message}`);
		}
	}
	return resultado;
}

// Restaura antes e só então guarda a cópia de cada log que existe agora, para
// a cópia nunca adotar uma alteração. A lista de cópias é a lista de logs que o
// projeto já teve, e o log que some continua nela.
function guardaCopias(raiz) {
	const resultado = restauraViolados(raiz);
	const pasta = pastaDasCopias(raiz);
	try {
		fs.mkdirSync(pasta, { recursive: true });
	} catch (erro) {
		resultado.erros.push(`pasta das cópias: ${erro.message}`);
		return resultado;
	}
	for (const log of logsDe(raiz)) {
		// Log que não voltou à cópia mantém a cópia antiga.
		if (resultado.falhou.has(path.resolve(log))) continue;
		try {
			const nome = encodeURIComponent(path.relative(raiz, log));
			fs.writeFileSync(path.join(pasta, nome), fs.readFileSync(log));
		} catch (erro) {
			resultado.erros.push(`${log}: ${erro.message}`);
		}
	}
	return resultado;
}

// Texto único para o usuário, ou null quando não há nada a dizer.
function aviso({ restaurados, erros }) {
	const partes = [];
	if (restaurados.length) partes.push(`log de decisões restaurado (${restaurados.join(', ')})`);
	if (erros.length) partes.push(`não deu para conferir: ${erros.join('; ')}`);
	return partes.length ? `alicerce: ${partes.join('. ')}.` : null;
}

// O nome de um arquivo de .audit/ entra no contexto do modelo. Só letra, dígito,
// ponto, hífen e sublinhado: sem espaço nem pontuação, o nome não forma frase.
const NOME_SEGURO = /^[\p{L}\p{N}._-]+$/u;
function nomeSeguroParaPrompt(caminho) {
	return NOME_SEGURO.test(path.basename(caminho));
}

module.exports = { raizDoProjeto, logsDe, nomeSeguroParaPrompt, pastaDasCopias, guardaCopias, restauraViolados, aviso };
