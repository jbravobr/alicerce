const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Um teste desligado deixa a suíte verde sem provar o comportamento. O portão
// barra o commit que acrescenta um, e só em arquivo de teste.
const ARQUIVO_DE_TESTE = [
	/(?:^|\/)(?:tests?|specs?|__tests__|e2e)\//i,
	/\.(?:test|spec|e2e)\.[cm]?[jt]sx?$/i,
	/(?:^|\/)test_[^/]*\.py$/,
	/_test\.(?:py|go|rs|exs?)$/,
	/_spec\.rb$/,
	/Tests?\.(?:java|kt|cs|scala|groovy|php)$/,
	/\.feature$/,
];

// Presos ao começo da linha: o marcador citado dentro de string ou comentário não conta.
const MARCADORES = [
	/^\s*(?:it|test|describe|context|suite|specify)(?:\.(?:describe|concurrent|serial|parallel))*\.(?:skip|only|todo|fixme|skipIf)\b/,
	/^\s*[xf](?:it|test|describe|context|specify)(?=\s*\(|\s+['"])/,
	/^\s*(?:it|test|describe|suite)\s*\(.*\{\s*(?:skip|only|todo)\s*:(?!\s*false\b)/,
	/^\s*@pytest\.mark\.(?:skip|skipif|xfail)\b/,
	/^\s*@(?:unittest\.)?(?:skip|skipIf|skipUnless|expectedFailure)\b/,
	/^\s*(?:self\.skipTest|pytest\.skip)\s*\(/,
	/^\s*t\.Skip(?:f|Now)?\s*\(/,
	/^\s*@(?:Disabled|Ignore)\b/,
	/^\s*\[\s*(?:\w+(?:\([^)]*\))?\s*,\s*)*(?:Ignore|Explicit)\b/,
	/^\s*\[(?:Fact|Theory)\s*\([^)]*\bSkip\s*=/,
	/^\s*#\[ignore\b/,
	/^\s*\$this->markTest(?:Skipped|Incomplete)\s*\(/,
	/^\s*(?:@\w+\s+)*@(?:wip|ignore|skip|pending)\b/i,
];

const ehArquivoDeTeste = (caminho) => ARQUIVO_DE_TESTE.some((r) => r.test(caminho.replace(/\\/g, '/')));
const desliga = (linha) => MARCADORES.some((r) => r.test(linha));

function caminhoDe(cabecalho) {
	let c = cabecalho.replace(/\t$/, '');
	if (c.startsWith('"') && c.endsWith('"')) c = c.slice(1, -1).replace(/\\(.)/g, '$1');
	return c.replace(/^b\//, '');
}

// As linhas acrescentadas e removidas de cada arquivo, de um ou mais diffs unificados
// e dos arquivos novos, que entram inteiros.
function doDiff(texto, novos = []) {
	const mapa = new Map();
	const de = (arquivo) => {
		if (!mapa.has(arquivo)) mapa.set(arquivo, { mais: [], menos: [] });
		return mapa.get(arquivo);
	};
	let atual = null;
	let noCorpo = false;
	for (const linha of texto.split('\n')) {
		if (linha.startsWith('diff --git ')) noCorpo = false;
		else if (!noCorpo) {
			if (linha.startsWith('+++ ')) atual = caminhoDe(linha.slice(4));
			else if (linha.startsWith('@@')) noCorpo = true;
		} else if (!linha.startsWith('@@')) {
			if (linha[0] === '+') de(atual).mais.push(linha.slice(1));
			else if (linha[0] === '-') de(atual).menos.push(linha.slice(1));
		}
	}
	for (const { arquivo, texto: conteudo } of novos) de(arquivo).mais.push(...conteudo.split('\n'));
	return mapa;
}

// Os marcadores que o diff acrescenta além dos que remove, por arquivo de teste.
function desligados(mapa) {
	return [...mapa].flatMap(([arquivo, { mais, menos }]) => {
		if (!ehArquivoDeTeste(arquivo)) return [];
		const removidos = menos.filter(desliga).length;
		return mais.filter(desliga).slice(removidos).map((linha) => ({ arquivo, linha }));
	});
}

const DIFF = ['diff', '-U0', '--no-color', '--no-ext-diff', '-M', '--src-prefix=a/', '--dst-prefix=b/'];

// O que o commit acrescenta, lido do git na raiz. nomeados são relativos à raiz,
// com null no que o portão não sabe ler. null quando o git falha.
function doCommit(raiz, { todos, nomeiaCodigo, nomeados }) {
	const git = (args) => execFileSync('git', ['-C', raiz, '-c', 'core.quotepath=off', ...args], { encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
	try {
		const conhecidos = nomeados.length && nomeados.every((n) => n !== null) ? nomeados : null;
		const textos = [git([...DIFF, '--cached'])];
		if (todos || nomeiaCodigo) textos.push(git([...DIFF, ...(todos || !conhecidos ? [] : ['--', ...conhecidos])]));
		const soltos = nomeiaCodigo ? git(['ls-files', '--others', '--exclude-standard', '-z', '--', ...(conhecidos ?? [])]).split('\0').filter(ehArquivoDeTeste) : [];
		const novos = soltos.map((arquivo) => ({ arquivo, texto: fs.readFileSync(path.join(raiz, arquivo), 'utf8') }));
		return desligados(doDiff(textos.join('\n'), novos));
	} catch {
		return null;
	}
}

module.exports = { ehArquivoDeTeste, doDiff, desligados, doCommit };
