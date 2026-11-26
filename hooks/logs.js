// Onde ficam os logs de decisões de um projeto e a cópia de cada um.
// A cópia é o estado do log antes de um comando de shell. O log só cresce:
// depois do comando, ele precisa começar com a cópia.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

function logsDe(raiz) {
	const lista = [path.join(raiz, 'decisions.tsv')];
	const audit = path.join(raiz, '.audit');
	if (fs.existsSync(audit)) {
		for (const f of fs.readdirSync(audit)) if (f.endsWith('.tsv')) lista.push(path.join(audit, f));
	}
	return lista.filter((f) => fs.existsSync(f));
}

function pastaDasCopias(raiz) {
	const chave = crypto.createHash('sha1').update(path.resolve(raiz).toLowerCase()).digest('hex').slice(0, 16);
	return path.join(os.tmpdir(), 'alicerce-copias', chave);
}

// Guarda a cópia de cada log que existe agora. A cópia só avança: o log que
// deixou de começar com ela é restaurado antes, e nunca vira a cópia nova.
// A lista de cópias é a lista de logs que o projeto já teve, e o log que some
// continua nela. Devolve os caminhos restaurados.
function guardaCopias(raiz) {
	const restaurados = restauraViolados(raiz);
	const pasta = pastaDasCopias(raiz);
	fs.mkdirSync(pasta, { recursive: true });
	for (const log of logsDe(raiz)) {
		const nome = encodeURIComponent(path.relative(raiz, log));
		fs.writeFileSync(path.join(pasta, nome), fs.readFileSync(log));
	}
	return restaurados;
}

// Confere cada log contra a cópia. Restaura o que deixou de começar com ela e
// devolve os caminhos restaurados.
function restauraViolados(raiz) {
	const pasta = pastaDasCopias(raiz);
	if (!fs.existsSync(pasta)) return [];
	const restaurados = [];
	for (const nome of fs.readdirSync(pasta)) {
		const log = path.join(raiz, decodeURIComponent(nome));
		const copia = fs.readFileSync(path.join(pasta, nome));
		const atual = fs.existsSync(log) ? fs.readFileSync(log) : null;
		if (atual && atual.length >= copia.length && atual.subarray(0, copia.length).equals(copia)) continue;
		fs.mkdirSync(path.dirname(log), { recursive: true });
		fs.writeFileSync(log, copia);
		restaurados.push(log);
	}
	return restaurados;
}

module.exports = { logsDe, guardaCopias, restauraViolados };
