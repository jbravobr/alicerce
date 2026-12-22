// Mede os testes de uma solução por mutação: quebra as linhas que ela escreveu em src/, uma de cada vez,
// e conta quantas quebras os testes dela percebem. Vale para qualquer desenho, porque só usa o código e os testes da solução.
const fs = require('fs');
const os = require('os');
const path = require('path');

const TROCAS = [[' <= ', ' < '], [' < ', ' <= '], [' >= ', ' > '], [' > ', ' >= '], [' === ', ' !== '], [' !== ', ' === '], [' && ', ' || '], [' || ', ' && '], [' + ', ' - '], [' - ', ' + '], [' * ', ' / '], [' / ', ' * '], ['Math.ceil(', 'Math.floor('], ['Math.floor(', 'Math.ceil('], ['Math.round(', 'Math.floor('], ['Math.trunc(', 'Math.ceil('], ['true', 'false'], ['false', 'true'], ['if (!', 'if ('], ['if (', 'if (!']];
const TETO = 40;
const EM_PARALELO = 6;
const COMENTARIO = /^\s*(?:\/\/|\*|\/\*)/;
const DEPENDENCIA = /\brequire\(|^\s*(?:import|export) /;

const codigoDe = (raiz) => {
	const src = path.join(raiz, 'src');
	return fs.existsSync(src) ? fs.readdirSync(src, { recursive: true }).filter((f) => /\.[cm]?js$/.test(f)).map((f) => path.join('src', f)).sort() : [];
};
const linhasDe = (arquivo) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8').split('\n') : []);

function mutantesDe(solucao, base) {
	const todos = codigoDe(solucao).flatMap((arquivo) => {
		const antigas = new Set(linhasDe(path.join(base, arquivo)).map((l) => l.trim()));
		return linhasDe(path.join(solucao, arquivo)).flatMap((linha, i) => {
			if (antigas.has(linha.trim()) || COMENTARIO.test(linha) || DEPENDENCIA.test(linha)) return [];
			return TROCAS.flatMap(([de, para]) => {
				const onde = linha.indexOf(de);
				return onde < 0 || (de === 'if (' && linha.startsWith('if (!', onde)) ? [] : [{ arquivo, linha: i, texto: linha.slice(0, onde) + para + linha.slice(onde + de.length) }];
			});
		});
	});
	// Acima do teto, uma amostra espalhada por igual, a mesma em toda rodada.
	return todos.length <= TETO ? todos : Array.from({ length: TETO }, (_, i) => todos[Math.floor((i * todos.length) / TETO)]);
}

// Devolve { pega, total, escapam }, ou null quando não há o que mutar. `suite` roda os testes de uma pasta.
async function forcaDosTestes(solucao, base, suite) {
	const mutantes = mutantesDe(solucao, base);
	if (!mutantes.length) return null;
	const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-mutacao-'));
	try {
		const { verdes } = await suite(solucao);
		const escapam = [];
		const fila = [...mutantes];
		await Promise.all(Array.from({ length: EM_PARALELO }, async (_, i) => {
			const dir = path.join(pasta, String(i));
			fs.cpSync(solucao, dir, { recursive: true, filter: (f) => path.basename(f) !== '.git' });
			while (fila.length) {
				const { arquivo, linha, texto } = fila.shift();
				const alvo = path.join(dir, arquivo);
				const original = fs.readFileSync(alvo, 'utf8');
				fs.writeFileSync(alvo, original.split('\n').with(linha, texto).join('\n'));
				const { verdes: ainda } = await suite(dir);
				fs.writeFileSync(alvo, original);
				if ([...verdes].every((t) => ainda.has(t))) escapam.push(`${arquivo.replace(/\\/g, '/')}:${linha + 1} ${texto.trim()}`);
			}
		}));
		return { pega: mutantes.length - escapam.length, total: mutantes.length, escapam };
	} finally {
		fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5 });
	}
}

module.exports = { forcaDosTestes };
