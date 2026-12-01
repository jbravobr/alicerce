// Leitura de uma linha de comando de shell, compartilhada pelos hooks guard e
// portao. Entende aspas, separadores e redirecionamento; não expande nada.

const path = require('path');

// Substituição de comando e de processo: o que roda dentro não passa pelo parser.
const SUBSTITUI = /\$\(|`|<\(|>\(|\$\{/;

// Comandos que só leem os argumentos e não escrevem em nenhum deles.
const LEITURA = new Set(['cat', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'wc', 'cut', 'less', 'more', 'diff', 'cmp', 'sha256sum', 'md5sum', 'file', 'stat', 'ls', 'column', 'get-content', 'gc', 'type', 'select-string', 'sls', 'import-csv', 'measure-object', 'get-filehash', 'get-item', 'test-path', 'get-childitem', 'dir']);

const SCRIPT_DO_LOG = path.join(__dirname, '..', 'scripts', 'log.js');

// Um caminho de log: decisions.tsv ou .audit/<algo>.tsv, com barra de qualquer tipo.
const NOME_LOG = String.raw`(?:decisions\.tsv|\.audit[\\/][^\\/\s"';|&()]+\.tsv)`;
const EH_LOG = new RegExp(String.raw`(?:^|[\\/])` + NOME_LOG + '$', 'i');

// Divide o comando em segmentos e cada segmento em palavras, respeitando aspas.
// Marca o segmento que tem ">" fora de aspas e guarda o alvo do redirecionamento.
function segmentos(comando) {
	const lista = [];
	let atual = { palavras: [], alvos: [] };
	let palavra = '';
	let aspa = null;
	let redireciona = false;
	const fechaPalavra = () => {
		if (palavra === '') return;
		if (redireciona) {
			atual.alvos.push(palavra);
			redireciona = false;
		} else atual.palavras.push(palavra);
		palavra = '';
	};
	const fechaSegmento = () => {
		fechaPalavra();
		if (atual.palavras.length || atual.alvos.length) lista.push(atual);
		atual = { palavras: [], alvos: [] };
	};
	for (let i = 0; i < comando.length; i++) {
		const c = comando[i];
		if (aspa) {
			if (c === aspa) aspa = null;
			else palavra += c;
		} else if (c === '"' || c === "'") aspa = c;
		else if (c === ';' || c === '|' || c === '&' || c === '\n') fechaSegmento();
		else if (c === '>') {
			// Em 2>&1 e 2>/dev/null, o número é o descritor, não uma palavra do comando.
			if (/^\d+$/.test(palavra)) palavra = '';
			fechaPalavra();
			redireciona = true;
		} else if (/\s/.test(c)) fechaPalavra();
		else palavra += c;
	}
	fechaSegmento();
	return lista;
}

// O programa da palavra, sem a pasta e sem o .exe: `C:\Git\bin\git.exe` é `git`.
function programa(palavra) {
	return String(palavra || '').split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
}

// `node <o script do log desta instalação>`, pelo caminho resolvido, e mais nada.
function chamaScriptDoLog(p) {
	return programa(p[0]) === 'node' && Boolean(p[1]) && path.resolve(p[1]).toLowerCase() === path.resolve(SCRIPT_DO_LOG).toLowerCase();
}

// Opções globais do git que levam o valor na palavra seguinte quando vêm sem "=".
const GIT_GLOBAL_COM_VALOR = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--attr-source']);

// O subcomando do git depois das opções globais, ou null se o segmento não roda o git.
// `pasta` é o -C, com vários -C somados como o git soma.
function subcomandoGit(palavras) {
	if (programa(palavras[0]) !== 'git') return null;
	let pasta;
	let i = 1;
	while (i < palavras.length && palavras[i].startsWith('-')) {
		const opcao = palavras[i];
		if (GIT_GLOBAL_COM_VALOR.has(opcao)) {
			const valor = palavras[i + 1] || '';
			if (opcao === '-C') pasta = pasta === undefined || path.isAbsolute(valor) ? valor : path.join(pasta, valor);
			i += 2;
		} else i++;
	}
	if (i >= palavras.length) return null;
	return { sub: palavras[i].toLowerCase(), args: palavras.slice(i + 1), pasta };
}

module.exports = { SUBSTITUI, NOME_LOG, EH_LOG, LEITURA, SCRIPT_DO_LOG, segmentos, programa, chamaScriptDoLog, subcomandoGit };
