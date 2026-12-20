const path = require('path');

const SUBSTITUICAO_DE_COMANDO_OU_PROCESSO = /\$\(|`|<\(|>\(/;

const LEITURA = new Set(['cat', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'wc', 'cut', 'less', 'more', 'diff', 'cmp', 'sha256sum', 'md5sum', 'file', 'stat', 'ls', 'column', 'get-content', 'gc', 'type', 'select-string', 'sls', 'import-csv', 'measure-object', 'get-filehash', 'get-item', 'test-path', 'get-childitem', 'dir']);

const SCRIPT_DO_LOG = path.join(__dirname, '..', 'scripts', 'log.js');

const NOME_LOG = String.raw`(?:decisions\.tsv|\.audit[\\/][^\\/\s"';|&()]+\.tsv)`;
const EH_LOG = new RegExp(String.raw`(?:^|[\\/])` + NOME_LOG + '$', 'i');

// Acima deste aninhamento de $( ), <( ) e >( ), a linha conta como mal formada.
const LIMITE_DE_ANINHAMENTO = 50;

// Um segmento é um comando simples. palavras: o comando e os argumentos, sem as
// aspas. alvos: o destino de > e de <>. entradas: a origem de <. corpos: o texto
// de um heredoc ou de <<<, que é dado do comando e não comando. internos: o texto
// das substituições que o segmento contém. subshells: a posição de cada ( aberto.
const novoSegmento = () => ({ palavras: [], alvos: [], entradas: [], corpos: [], internos: [] });

// Os escapes de $'...' no bash.
const ESCAPES_ANSI_C = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
// Os escapes da crase entre aspas duplas no PowerShell.
const ESCAPES_DA_CRASE = { 0: '\0', a: '\x07', b: '\b', e: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };

// O texto que o escape de $'...' em i produz e o índice do último caractere dele,
// ou null quando o código não forma um caractere.
function escapeAnsiC(texto, i) {
	const resto = texto.slice(i + 1, i + 10);
	if (Object.hasOwn(ESCAPES_ANSI_C, resto[0])) return { valor: ESCAPES_ANSI_C[resto[0]], fim: i + 1 };
	const codigo = /^(?:x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|([0-7]{1,3}))/.exec(resto);
	if (codigo) {
		const n = codigo[4] === undefined ? parseInt(codigo[1] ?? codigo[2] ?? codigo[3], 16) : parseInt(codigo[4], 8);
		return n > 0x10ffff ? null : { valor: String.fromCodePoint(n), fim: i + codigo[0].length };
	}
	if (resto[0] === 'c' && resto.length > 1) return { valor: String.fromCharCode(resto.charCodeAt(1) & 0x1f), fim: i + 2 };
	return resto.length ? { valor: `\\${resto[0]}`, fim: i + 1 } : null;
}

// Lê texto a partir de inicio como o shell do dialeto lê: 'bash', 'powershell' ou
// 'cmd'. Dentro de $( ), para no ) que a fecha e devolve o índice dele em fim. O
// texto de $( ), da crase, de <( ) e de >( ) fica na palavra e vai também para
// internos. aberta: aspa, escape ou substituição que o leitor não resolve.
function leTrecho(texto, inicio, emSubstituicao, nivel, dialeto) {
	const bash = dialeto === 'bash';
	const powershell = dialeto === 'powershell';
	const r = { segmentos: [], internos: [], aberta: false, fim: texto.length };
	const heredocs = [];
	let atual = novoSegmento();
	let palavra = '';
	let temPalavra = false;
	let destino = 'palavras';
	let tira = false;
	let aspa = null;
	let parenteses = 0;
	let subshells = [];
	const acrescenta = (trecho) => {
		palavra += trecho;
		temPalavra = true;
	};
	const fechaPalavra = () => {
		if (!temPalavra) return;
		if (destino === 'tag') heredocs.push({ tag: palavra, tira, segmento: atual });
		else atual[destino].push(palavra);
		destino = 'palavras';
		palavra = '';
		temPalavra = false;
	};
	const fechaSegmento = () => {
		fechaPalavra();
		destino = 'palavras';
		if (Object.values(atual).some((lista) => lista.length)) r.segmentos.push({ ...atual, subshells });
		atual = novoSegmento();
	};
	const substituicao = (i) => {
		if (nivel >= LIMITE_DE_ANINHAMENTO) return -1;
		const dentro = leTrecho(texto, i + 2, true, nivel + 1, dialeto);
		if (dentro.aberta) return -1;
		atual.internos.push(texto.slice(i + 2, dentro.fim));
		r.internos.push(atual.internos.at(-1));
		acrescenta(texto.slice(i, dentro.fim + 1));
		return dentro.fim;
	};
	// Fora do PowerShell, a crase é substituição de comando. Sem a que fecha, o bash
	// não roda a linha; o cmd a lê como caractere.
	const crase = (i) => {
		const fim = texto.indexOf('`', i + 1);
		if (fim < 0) {
			if (bash) return -1;
			acrescenta('`');
			return i;
		}
		atual.internos.push(texto.slice(i + 1, fim));
		r.internos.push(atual.internos.at(-1));
		acrescenta(texto.slice(i, fim + 1));
		return fim;
	};
	// Lê os corpos dos heredocs pendentes a partir do \n em i e devolve o índice do
	// \n que fecha a linha da última tag.
	const leCorpos = (i) => {
		for (const h of heredocs.splice(0)) {
			const linhas = [];
			while (i < texto.length) {
				const quebra = texto.indexOf('\n', i + 1);
				const fimDaLinha = quebra < 0 ? texto.length : quebra;
				const linha = texto.slice(i + 1, fimDaLinha).replace(/\r$/, '');
				i = fimDaLinha;
				if ((h.tira ? linha.replace(/^\t+/, '') : linha) === h.tag) break;
				linhas.push(linha);
			}
			h.segmento.corpos.push(linhas.join('\n'));
		}
		return i;
	};
	const aberta = () => {
		r.aberta = true;
		return r;
	};
	for (let i = inicio; i < texto.length; i++) {
		const c = texto[i];
		const depois = texto[i + 1];
		if (aspa === "$'") {
			if (c === "'") aspa = null;
			else if (c === '\\') {
				const escape = escapeAnsiC(texto, i);
				if (!escape) return aberta();
				palavra += escape.valor;
				i = escape.fim;
			} else palavra += c;
			continue;
		}
		if (aspa) {
			const expande = aspa === '"' || aspa === '@"';
			if (aspa.length === 2 && c === '\n' && texto.startsWith(`${aspa[1]}@`, i + 1)) {
				aspa = null;
				i += 2;
			} else if (c === aspa) aspa = null;
			else if (expande && bash && c === '\\' && depois !== undefined && '$`"\\\n'.includes(depois)) {
				// Entre aspas duplas, a barra do bash só escapa $, a crase, ", \ e a quebra de linha.
				if (depois !== '\n') palavra += depois;
				i++;
			} else if (expande && powershell && c === '`') {
				if (depois === undefined) return aberta();
				palavra += Object.hasOwn(ESCAPES_DA_CRASE, depois) ? ESCAPES_DA_CRASE[depois] : depois;
				i++;
			} else if (expande && c === '$' && depois === '(') {
				i = substituicao(i);
				if (i < 0) return aberta();
			} else if (expande && c === '`') {
				i = crase(i);
				if (i < 0) return aberta();
			} else palavra += c;
			continue;
		}
		const comecoDePalavra = !temPalavra;
		if ((bash && c === '\\') || (powershell && c === '`')) {
			// Fora de aspas, o escape torna literal o caractere seguinte. Antes da quebra
			// de linha, continua a linha: os dois somem e o segmento não fecha.
			if (depois === undefined) return aberta();
			if (depois === '\r' && texto[i + 2] === '\n') i += 2;
			else {
				if (depois !== '\n') acrescenta(depois);
				i++;
			}
		} else if (bash && c === '$' && (depois === "'" || depois === '"')) {
			aspa = depois === "'" ? "$'" : '"';
			temPalavra = true;
			i++;
		} else if (c === '"' || c === "'") {
			aspa = c;
			temPalavra = true;
		} else if (c === '@' && comecoDePalavra && (depois === "'" || depois === '"') && /^\r?\n/.test(texto.slice(i + 2, i + 4))) {
			aspa = `@${depois}`;
			temPalavra = true;
			i = texto.indexOf('\n', i + 2);
		} else if (c === '#' && comecoDePalavra) {
			const quebra = texto.indexOf('\n', i);
			i = (quebra < 0 ? texto.length : quebra) - 1;
		} else if ((c === '$' || c === '<' || c === '>') && depois === '(') {
			i = substituicao(i);
			if (i < 0) return aberta();
		} else if (c === '`') {
			i = crase(i);
			if (i < 0) return aberta();
		} else if (c === '\n') {
			fechaSegmento();
			i = leCorpos(i);
		} else if (c === ';' || c === '|' || c === '&') fechaSegmento();
		else if (c === '(') {
			parenteses++;
			fechaSegmento();
			subshells = [...subshells, i];
		} else if (c === ')') {
			fechaSegmento();
			if (emSubstituicao && parenteses === 0) {
				r.fim = i;
				return r;
			}
			parenteses = Math.max(0, parenteses - 1);
			subshells = subshells.slice(0, -1);
		} else if ((c === '{' || c === '}') && comecoDePalavra && (depois === undefined || /[\s;)|&]/.test(depois))) fechaSegmento();
		else if (c === '>') {
			// Em 2>&1, 2>/dev/null e *>$null, o que vem antes é o descritor, não uma palavra do comando.
			if (/^(\d+|\*)$/.test(palavra)) {
				palavra = '';
				temPalavra = false;
			}
			fechaPalavra();
			if (depois === '>' || depois === '|') i++;
			if (texto[i + 1] === '&') {
				i++;
				if (/[\d-]/.test(texto[i + 1] || '')) {
					while (/[\d-]/.test(texto[i + 1] || '')) i++;
					continue;
				}
			}
			destino = 'alvos';
		} else if (c === '<') {
			if (/^\d+$/.test(palavra)) {
				palavra = '';
				temPalavra = false;
			}
			fechaPalavra();
			if (depois === '<' && texto[i + 2] === '<') {
				i += 2;
				destino = 'corpos';
			} else if (depois === '<') {
				tira = texto[i + 2] === '-';
				i += tira ? 2 : 1;
				destino = 'tag';
			} else if (depois === '&') {
				i++;
				while (/[\d-]/.test(texto[i + 1] || '')) i++;
			} else if (depois === '>') {
				i++;
				destino = 'alvos';
			} else destino = 'entradas';
		} else if (/\s/.test(c)) fechaPalavra();
		else acrescenta(c);
	}
	if (aspa || emSubstituicao) r.aberta = true;
	fechaSegmento();
	return r;
}

// dialeto: o shell que roda o comando, 'bash', 'powershell' ou 'cmd'.
function le(comando, dialeto = 'bash') {
	const { segmentos, internos, aberta } = leTrecho(String(comando), 0, false, 0, dialeto);
	return { segmentos, internos, aberta };
}

function programa(palavra) {
	return String(palavra || '').split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
}

const SCRIPTS_DO_LOG = [SCRIPT_DO_LOG, path.join(__dirname, '..', 'scripts', 'fechamento.js')].map((s) => path.resolve(s).toLowerCase());

function chamaScriptDoLog(p) {
	return programa(p[0]) === 'node' && Boolean(p[1]) && SCRIPTS_DO_LOG.includes(path.resolve(p[1]).toLowerCase());
}

const GIT_GLOBAL_COM_VALOR = new Set(['-C', '-c', '--config-env', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--attr-source']);

// `pasta` é o -C, com vários -C somados como o git soma. `configurado`: outra opção
// global pode mudar o que o comando faz.
function subcomandoGit(palavras) {
	if (programa(palavras[0]) !== 'git') return null;
	let pasta;
	let configurado = false;
	let i = 1;
	while (i < palavras.length && palavras[i].startsWith('-')) {
		const opcao = palavras[i];
		configurado ||= !['-C', '-P', '--no-pager'].includes(opcao);
		if (GIT_GLOBAL_COM_VALOR.has(opcao)) {
			const valor = palavras[i + 1] || '';
			if (opcao === '-C') pasta = pasta === undefined || path.isAbsolute(valor) ? valor : path.join(pasta, valor);
			i += 2;
		} else i++;
	}
	if (i >= palavras.length) return null;
	return { sub: palavras[i].toLowerCase(), args: palavras.slice(i + 1), pasta, configurado };
}

module.exports = { SUBSTITUICAO_DE_COMANDO_OU_PROCESSO, NOME_LOG, EH_LOG, LEITURA, SCRIPT_DO_LOG, le, programa, chamaScriptDoLog, subcomandoGit };
