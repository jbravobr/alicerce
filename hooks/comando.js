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
// de um heredoc ou de <<<, que é dado do comando e não comando.
const novoSegmento = () => ({ palavras: [], alvos: [], entradas: [], corpos: [] });

// Lê texto a partir de inicio como o shell lê. Dentro de $( ), para no ) que a
// fecha e devolve o índice dele em fim. O texto de $( ), da crase, de <( ) e de
// >( ) fica na palavra e vai também para internos. aberta: aspa, here-string ou
// substituição sem fechar.
function leTrecho(texto, inicio, emSubstituicao, nivel) {
	const r = { segmentos: [], internos: [], aberta: false, fim: texto.length };
	const heredocs = [];
	let atual = novoSegmento();
	let palavra = '';
	let temPalavra = false;
	let destino = 'palavras';
	let tira = false;
	let aspa = null;
	let parenteses = 0;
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
		if (Object.values(atual).some((lista) => lista.length)) r.segmentos.push(atual);
		atual = novoSegmento();
	};
	const substituicao = (i) => {
		if (nivel >= LIMITE_DE_ANINHAMENTO) return -1;
		const dentro = leTrecho(texto, i + 2, true, nivel + 1);
		if (dentro.aberta) return -1;
		r.internos.push(texto.slice(i + 2, dentro.fim));
		acrescenta(texto.slice(i, dentro.fim + 1));
		return dentro.fim;
	};
	// Sem a crase que fecha, ela é o escape do PowerShell, e não substituição.
	const crase = (i) => {
		const fim = texto.indexOf('`', i + 1);
		if (fim < 0) {
			acrescenta('`');
			return i;
		}
		r.internos.push(texto.slice(i + 1, fim));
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
	for (let i = inicio; i < texto.length; i++) {
		const c = texto[i];
		const depois = texto[i + 1];
		if (aspa) {
			const expande = aspa === '"' || aspa === '@"';
			if (aspa.length === 2 && c === '\n' && texto.startsWith(`${aspa[1]}@`, i + 1)) {
				aspa = null;
				i += 2;
			} else if (c === aspa) aspa = null;
			else if (expande && c === '$' && depois === '(') {
				i = substituicao(i);
				if (i < 0) {
					r.aberta = true;
					return r;
				}
			} else if (expande && c === '`') i = crase(i);
			else palavra += c;
			continue;
		}
		const comecoDePalavra = !temPalavra;
		if (c === '"' || c === "'") {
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
			if (i < 0) {
				r.aberta = true;
				return r;
			}
		} else if (c === '`') i = crase(i);
		else if (c === '\n') {
			fechaSegmento();
			i = leCorpos(i);
		} else if (c === ';' || c === '|' || c === '&') fechaSegmento();
		else if (c === '(') {
			parenteses++;
			fechaSegmento();
		} else if (c === ')') {
			fechaSegmento();
			if (emSubstituicao && parenteses === 0) {
				r.fim = i;
				return r;
			}
			parenteses = Math.max(0, parenteses - 1);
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

function le(comando) {
	const { segmentos, internos, aberta } = leTrecho(String(comando), 0, false, 0);
	return { segmentos, internos, aberta };
}

const segmentos = (comando) => le(comando).segmentos;

function programa(palavra) {
	return String(palavra || '').split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
}

function chamaScriptDoLog(p) {
	return programa(p[0]) === 'node' && Boolean(p[1]) && path.resolve(p[1]).toLowerCase() === path.resolve(SCRIPT_DO_LOG).toLowerCase();
}

const GIT_GLOBAL_COM_VALOR = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--attr-source']);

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

module.exports = { SUBSTITUICAO_DE_COMANDO_OU_PROCESSO, NOME_LOG, EH_LOG, LEITURA, SCRIPT_DO_LOG, le, segmentos, programa, chamaScriptDoLog, subcomandoGit };
