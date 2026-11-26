// A regra de leitura dos arquivos do plugin (playbooks), que um plugin não pode
// declarar. Fora do projeto, a leitura é negada sem ela (medido no e2e).
// No cache de plugins, a regra cobre todas as versões, porque o caminho muda a cada uma.

const path = require('path');

function regraDeLeitura(raiz, home) {
	const r = raiz.replace(/\\/g, '/');
	const h = home.replace(/\\/g, '/');
	const cache = r.match(/^(.*\/plugins\/cache\/[^/]+)\//);
	const alvo = cache ? cache[1] : r;
	const rel = path.posix.relative(h.toLowerCase(), alvo.toLowerCase());
	const naPessoal = rel && !rel.startsWith('..') && !path.posix.isAbsolute(rel);
	return naPessoal ? `Read(~/${alvo.slice(h.length + 1)}/**)` : `Read(${alvo}/**)`;
}

module.exports = { regraDeLeitura };
