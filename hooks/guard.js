// Hook PreToolUse. Pede confirmação antes do que não se desfaz: descartar
// trabalho, forçar um push, ler segredo ou mudar a prova do projeto.
// Falha de leitura da entrada libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');
const path = require('path');
const { SO_TEXTO, desembrulha } = require('./portao');
const { le, programa, subcomandoGit } = require('./comando');

function pede(motivo) {
	process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: motivo } }));
	process.exit(0);
}

const PROVA_NO_SHELL = /(?:^|[\\/])alicerce\.json$/i;
const EH_PROVA = /(?:^|[\\/])\.claude[\\/]alicerce\.json$/i;
const PEDE_PROVA = 'O .claude/alicerce.json declara a prova que o portão exige. Mudar o comando de teste muda o que conta como verde. Confirme antes de seguir.';

const MODELO_SEM_SEGREDO = /\.(example|sample|template|dist)$/i;
const EH_SEGREDO = (caminho) => /^\.env(\.[\w.-]+)?$/i.test(caminho.split(/[\\/]/).pop()) && !MODELO_SEM_SEGREDO.test(caminho);
const PEDE_SEGREDO = 'O arquivo guarda segredos. O que entra no contexto não sai mais. Confirme antes de seguir.';
const LE_CONTEUDO = new Set(['cat', 'bat', 'head', 'tail', 'less', 'more', 'grep', 'egrep', 'fgrep', 'rg', 'cut', 'diff', 'sort', 'uniq', 'awk', 'sed', 'strings', 'xxd', 'od', 'base64', 'column', 'nl', 'get-content', 'gc', 'type', 'select-string', 'sls', 'import-csv', 'source', '.', 'jq']);

const ALTERA_TODOS = new Set(['tee', 'mv', 'move', 'move-item', 'mi', 'rm', 'truncate', 'touch', 'set-content', 'sc', 'add-content', 'ac', 'out-file', 'remove-item', 'ri', 'del', 'erase', 'clear-content', 'clc', 'new-item', 'ni']);
const ESCREVE_NO_ULTIMO = new Set(['cp', 'copy', 'copy-item', 'cpi']);
// Sem -e nem -f, o primeiro argumento solto é o padrão ou o script, não um arquivo.
const PADRAO_PRIMEIRO = new Set(['grep', 'egrep', 'fgrep', 'rg', 'sed', 'awk', 'jq']);
function lidos(prog, args) {
	const sinal = prog === 'jq' ? /^(-f|--from-file)/ : /^(-[ef]|--regexp|--file|--expression)/;
	if (!PADRAO_PRIMEIRO.has(prog) || args.some((a) => sinal.test(a))) return args;
	const padrao = args.findIndex((a) => !a.startsWith('-'));
	return args.filter((_, i) => i !== padrao);
}

const curta = (args, letra) => args.some((a) => new RegExp(`^-[^-]*${letra}`).test(a));
const longa = (args, ...nomes) => args.some((a) => nomes.includes(a.split('=')[0]));
const criaBranch = (a) => curta(a, '[bB]') || longa(a, '--orphan');
const restauraArquivo = (a, existe) => !criaBranch(a) && a.some((x) => !x.startsWith('-') && existe(x));
const DESCARTA = {
	reset: (a) => longa(a, '--hard'),
	clean: (a) => !curta(a, 'n') && !longa(a, '--dry-run'),
	checkout: (a, existe) => a.includes('--') || a.includes('.') || curta(a, 'f') || longa(a, '--force') || restauraArquivo(a, existe),
	restore: (a) => !(curta(a, 'S') || longa(a, '--staged')) || curta(a, 'W') || longa(a, '--worktree'),
	stash: (a) => a[0] === 'drop' || a[0] === 'clear',
	switch: (a) => curta(a, 'f') || longa(a, '--force', '--discard-changes'),
};
// Semântica de glob do rg: `*` e `?` também casam o ponto inicial do nome.
function globParaRegex(glob) {
	let r = '';
	for (let i = 0; i < glob.length; i++) {
		const c = glob[i];
		if (glob.startsWith('**/', i)) { r += '(?:.*/)?'; i += 2; }
		else if (glob.startsWith('**', i)) { r += '.*'; i += 1; }
		else if (c === '*') r += '[^/]*';
		else if (c === '?') r += '[^/]';
		else if (c === '{') r += '(?:';
		else if (c === '}') r += ')';
		else if (c === ',') r += '|';
		else if (c === '[' || c === ']') r += c;
		else r += c.replace(/[.+^$()|\\]/g, '\\$&');
	}
	return new RegExp(`(?:^|/)${r}$`, 'i');
}
const SUFIXOS_DE_SEGREDO = ['', '.local', '.production', '.development', '.staging', '.test', '.prod', '.dev'];
const NOME_ENV_COM_SUFIXO = (glob) => /^\.env\./i.test(glob.split('/').pop()) && !MODELO_SEM_SEGREDO.test(glob);
const NOMES_DE_SEGREDO = SUFIXOS_DE_SEGREDO.flatMap((s) => [`.env${s}`, `a/.env${s}`]);
const globLeSegredo = (glob) => {
	try {
		const r = globParaRegex(glob.replace(/\\/g, '/'));
		return EH_SEGREDO(glob) || NOME_ENV_COM_SUFIXO(glob.replace(/\\/g, '/')) || NOMES_DE_SEGREDO.some((n) => r.test(n));
	} catch {
		return true;
	}
};
const LIMITE_DE_SHELLS = 4;
const NAO_LIDO = 'O hook não consegue ler este comando para saber se ele descarta trabalho, lê segredo ou muda a prova. Confirme antes de seguir.';

function escritos(prog, args) {
	if (ALTERA_TODOS.has(prog)) return args;
	if (ESCREVE_NO_ULTIMO.has(prog)) return args.slice(-1);
	if (prog === 'sed' && (curta(args, 'i') || longa(args, '--in-place'))) return args;
	return [];
}

const NAO_LANCA = new Set([...SO_TEXTO, ...LE_CONTEUDO, ...ALTERA_TODOS, ...ESCREVE_NO_ULTIMO, 'git', 'which', 'where', 'man', 'get-help']);

// O srt roda o texto de -c ou, sem ele, o único argumento.
function textoDoSrt(args) {
	for (let i = 0; i < args.length; i++) {
		if (args[i] === '-c') return args[i + 1];
		if (['-s', '--settings', '--control-fd'].includes(args[i])) i++;
		else if (!args[i].startsWith('-')) return i === args.length - 1 ? args[i] : undefined;
	}
	return undefined;
}

function motivoDoComando(palavras, dialeto, cwd, profundidade) {
	const alvo = desembrulha(palavras);
	if (alvo.bruto !== undefined) return NAO_LIDO;
	if (alvo.texto !== undefined) return pedeConfirmacao(alvo.texto, alvo.dialeto, cwd, profundidade + 1);
	const p = alvo.palavras || [];
	const prog = programa(p[0]);
	const args = p.slice(1);
	if (/^(?:srt(?:\.cmd|\.ps1)?|sandbox-runtime(?:@.*)?)$/.test(prog)) {
		const texto = textoDoSrt(args);
		if (texto !== undefined) return pedeConfirmacao(texto, dialeto, cwd, profundidade + 1);
	}
	if (LE_CONTEUDO.has(prog) && lidos(prog, args).some(EH_SEGREDO)) return PEDE_SEGREDO;
	if (escritos(prog, args).some((a) => PROVA_NO_SHELL.test(a))) return PEDE_PROVA;
	const git = prog === 'git' && subcomandoGit(p);
	const existe = (x) => fs.existsSync(path.resolve(cwd, git.pasta || '', x));
	if (git && Object.hasOwn(DESCARTA, git.sub) && DESCARTA[git.sub](git.args, existe)) return `git ${git.sub} descarta trabalho que o git não guarda. Confirme antes de seguir.`;
	return null;
}

// Um programa desconhecido pode rodar o comando que recebe, como timeout, npx e
// xargs. Cada palavra dele pode abrir esse comando, menos o ponto, que também é a pasta atual.
function motivoDoLancador(palavras, dialeto, cwd, profundidade) {
	const p = desembrulha(palavras).palavras || [];
	if (!p.length || NAO_LANCA.has(programa(p[0]))) return null;
	for (let i = 1; i < p.length; i++) {
		const motivo = p[i] !== '.' && motivoDoComando(p.slice(i), dialeto, cwd, profundidade);
		if (motivo) return motivo;
	}
	return null;
}

function pedeConfirmacao(comando, dialeto, cwd, profundidade = 0) {
	if (profundidade > LIMITE_DE_SHELLS) return NAO_LIDO;
	const lido = le(comando, dialeto);
	for (const s of lido.segmentos) {
		for (const texto of s.internos) {
			const motivo = pedeConfirmacao(texto, dialeto, cwd, profundidade + 1);
			if (motivo) return motivo;
		}
		if (s.alvos.some((a) => PROVA_NO_SHELL.test(a))) return PEDE_PROVA;
		if (s.entradas.some(EH_SEGREDO)) return PEDE_SEGREDO;
		const motivo = motivoDoComando(s.palavras, dialeto, cwd, profundidade) || motivoDoLancador(s.palavras, dialeto, cwd, profundidade);
		if (motivo) return motivo;
	}
	return null;
}

module.exports = { pedeConfirmacao };
if (require.main !== module) return;

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch (erro) {
	process.stdout.write(JSON.stringify({ systemMessage: `alicerce guard: entrada ilegível, nenhuma trava aplicada a esta chamada (${erro.message})` }));
	process.exit(0);
}

const ferramenta = evento.tool_name;
const entrada = evento.tool_input || {};

if (ferramenta === 'Edit' || ferramenta === 'Write') {
	const caminho = path.posix.normalize(String(entrada.file_path || '').replace(/\\/g, '/'));
	if (EH_PROVA.test(caminho)) pede(PEDE_PROVA);
}

if (['Read', 'Grep', 'Edit', 'Write'].includes(ferramenta) && EH_SEGREDO(String(entrada.file_path || entrada.path || ''))) pede(PEDE_SEGREDO);
if (ferramenta === 'Grep' && entrada.glob && globLeSegredo(String(entrada.glob))) pede(PEDE_SEGREDO);

if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
	const comando = String(entrada.command || '');
	const dialeto = ferramenta === 'PowerShell' ? 'powershell' : 'bash';
	const forcePush = /\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(--force(-with-lease|-if-includes)?(=\S+)?|-[A-Za-z]*f[A-Za-z]*|\+[\w./-]+)(\s|$)/;
	if (forcePush.test(comando)) {
		pede('Force-push não se desfaz em branch compartilhada. Confirme antes de seguir.');
	}
	const motivo = pedeConfirmacao(comando, dialeto, evento.cwd || process.cwd());
	if (motivo) pede(motivo);
}
