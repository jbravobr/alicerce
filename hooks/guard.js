// Hook PreToolUse. Duas travas:
// 1. O log de decisões é só de acréscimo: nega Edit e Write nele, e nega todo
//    comando de shell que cita o log e não é uma leitura conhecida nem a
//    chamada literal do script do log. Na dúvida, nega.
// 2. Pede confirmação antes do que não se desfaz.
// Falha de leitura da entrada libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');
const path = require('path');
const { raizDoProjeto, logsDe, guardaCopias, aviso: avisoDosLogs } = require('./logs');
const { MODELO_DO_TIPO, decidePapel, rotaDaCorrecao } = require('./papeis');
const { reprovouACorrecao, desembrulha } = require('./portao');
const { SUBSTITUICAO_DE_COMANDO_OU_PROCESSO, NOME_LOG, EH_LOG, LEITURA, SCRIPT_DO_LOG: SCRIPT, le, programa, subcomandoGit, chamaScriptDoLog } = require('./comando');

// Aviso ao usuário que acompanha a saída do hook, que é sempre um objeto só.
let aviso = null;

function sai(especifico) {
	process.stdout.write(JSON.stringify({
		...(aviso ? { systemMessage: aviso } : {}),
		hookSpecificOutput: { hookEventName: 'PreToolUse', ...especifico },
	}));
	process.exit(0);
}

function decide(decisao, motivo) {
	sai({ permissionDecision: decisao, permissionDecisionReason: motivo });
}

const MODELOS = new Set(['opus', 'fable', 'sonnet']);
const SO_ACRESCIMO = `O log de decisões é só de acréscimo. Grave com: node ${SCRIPT} <logfile> <phase> <decision> <why> <evidence> <result>, com o caminho literal. Para ler, use cat, head, tail, grep, wc, Get-Content ou Select-String. Uma decisão errada recebe uma linha nova que a substitui.`;

// Cita o log quando o nome não está colado a outra letra, dígito, ponto ou hífen.
const CITA_LOG = new RegExp(String.raw`(?<![\w.-])` + NOME_LOG + String.raw`(?![\w.-])`, 'i');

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
		const alvo = desembrulha(s.palavras);
		if (alvo.bruto !== undefined) return NAO_LIDO;
		if (alvo.texto !== undefined) {
			const motivo = pedeConfirmacao(alvo.texto, alvo.dialeto, cwd, profundidade + 1);
			if (motivo) return motivo;
			continue;
		}
		const p = alvo.palavras || [];
		const prog = programa(p[0]);
		if (LE_CONTEUDO.has(prog) && lidos(prog, p.slice(1)).some(EH_SEGREDO)) return PEDE_SEGREDO;
		if (escritos(prog, p.slice(1)).some((a) => PROVA_NO_SHELL.test(a))) return PEDE_PROVA;
		const git = prog === 'git' && subcomandoGit(p);
		const existe = (x) => fs.existsSync(path.resolve(cwd, git.pasta || '', x));
		if (git && Object.hasOwn(DESCARTA, git.sub) && DESCARTA[git.sub](git.args, existe)) return `git ${git.sub} descarta trabalho que o git não guarda. Confirme antes de seguir.`;
	}
	return null;
}

// ${x} pode montar o nome do log fora da vista do parser.
const EXPANDE_VARIAVEL = /\$\{/;

// Subcomandos do git que não mexem no arquivo da pasta de trabalho.
const GIT_LEITURA = new Set(['add', 'commit', 'diff', 'log', 'show', 'status', 'blame', 'check-attr', 'ls-files']);
const COPIA = new Set(['cp', 'copy', 'copy-item', 'cpi']);

function segmentoPermitido(s) {
	if (s.alvos.some((a) => EH_LOG.test(a))) return false;
	const p = s.palavras;
	const programa = (p[0] || '').toLowerCase();
	if (chamaScriptDoLog(p)) return true;
	if (LEITURA.has(programa)) return true;
	const git = subcomandoGit(p);
	if (git) {
		// -c, --config-env e --exec-path trocam o programa que o git roda, como o pager: fora da leitura.
		const globais = p.slice(1, p.length - git.args.length - 1);
		return GIT_LEITURA.has(git.sub) && !globais.some((x) => /^(-c|--config-env|--exec-path)/.test(x)) && !p.some((x) => x.startsWith('--output'));
	}
	if (COPIA.has(programa)) return !EH_LOG.test(p[p.length - 1] || '');
	return false;
}

function escreveNoLog(comando, dialeto) {
	if (CITA_LOG.test(comando) && (SUBSTITUICAO_DE_COMANDO_OU_PROCESSO.test(comando) || EXPANDE_VARIAVEL.test(comando))) return true;
	const lido = le(comando, dialeto);
	if (lido.aberta) return CITA_LOG.test(comando);
	if (lido.internos.some((texto) => escreveNoLog(texto, dialeto))) return true;
	return lido.segmentos.some((s) => {
		const texto = [...s.palavras, ...s.alvos, ...s.entradas, ...s.corpos].join(' ');
		return CITA_LOG.test(texto) && !segmentoPermitido(s);
	});
}

function leLogs(cwd) {
	const lidos = { linhas: [], ilegiveis: [] };
	for (const log of logsDe(raizDoProjeto(cwd))) {
		let texto;
		try {
			texto = fs.readFileSync(log, 'utf8');
		} catch (erro) {
			lidos.ilegiveis.push(`${log} (${erro.code || erro.message})`);
			continue;
		}
		for (const linha of texto.split('\n')) {
			const celulas = linha.split('\t');
			lidos.linhas.push({ ts: celulas[0].trim(), phase: celulas[1] || '', result: celulas[5] || '' });
		}
	}
	return lidos;
}

function reprovada(transcript, cwd) {
	try {
		return reprovouACorrecao(transcript, cwd);
	} catch {
		return true;
	}
}

function rotaDe(entrada, papel, transcript, cwd) {
	if (papel.papel === 'correcao' && papel.escalou) return { model: String(entrada.model).toLowerCase() === 'fable' ? 'fable' : 'opus', effort: papel.effort };
	if (papel.papel === 'correcao') return rotaDaCorrecao(String(entrada.prompt || ''), reprovada(transcript, cwd));
	return { model: Object.hasOwn(MODELO_DO_TIPO, entrada.subagent_type) ? MODELO_DO_TIPO[entrada.subagent_type] : entrada.model, effort: papel.effort };
}

function checaAgente(entrada, cwd, transcript) {
	if (entrada.subagent_type === 'fork') return;
	const papel = decidePapel({ prompt: String(entrada.prompt || ''), effortPedido: entrada.effort, tipo: entrada.subagent_type, ...leLogs(cwd), agora: Date.now() });
	const { model, effort, motivo } = rotaDe(entrada, papel, transcript, cwd);
	const erros = [];
	if (!model) erros.push('falta model');
	else if (!MODELOS.has(String(model).toLowerCase())) erros.push(`model da política (${[...MODELOS].join(', ')}), não ${model}`);
	if (papel.tipo === 'nega') erros.push(papel.motivo);
	if (erros.length) {
		decide('deny', `Chamada Agent fora da regra: ${erros.join('; ').replace(/\.$/, '')}. Veja a seção Subagentes das regras do alicerce.`);
	}
	const trocouModelo = model !== entrada.model ? ` (model reescrito de ${entrada.model || 'ausente'})` : '';
	const notas = trocouModelo + (String(entrada.effort ?? '').toLowerCase() !== effort ? ` (reescrito de ${entrada.effort || 'ausente'})` : '') + (papel.escalou ? ' (escala)' : '') + (motivo ? ` (${motivo})` : '');
	aviso = `alicerce: papel ${papel.papel} -> ${model}/${effort}${notas}`;
	// Sem permissionDecision: a avaliação normal de permissão do Agent continua valendo.
	sai({ updatedInput: { ...entrada, model, effort } });
}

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
	if (EH_LOG.test(caminho)) decide('deny', SO_ACRESCIMO);
	if (EH_PROVA.test(caminho)) decide('ask', PEDE_PROVA);
}

if (['Read', 'Grep', 'Edit', 'Write'].includes(ferramenta) && EH_SEGREDO(String(entrada.file_path || entrada.path || ''))) decide('ask', PEDE_SEGREDO);
if (ferramenta === 'Grep' && entrada.glob && globLeSegredo(String(entrada.glob))) decide('ask', PEDE_SEGREDO);

if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
	const comando = String(entrada.command || '');
	const dialeto = ferramenta === 'PowerShell' ? 'powershell' : 'bash';
	if (escreveNoLog(comando, dialeto)) decide('deny', SO_ACRESCIMO);
	// O hook integrity.js compara o log com esta cópia depois do comando.
	try {
		aviso = avisoDosLogs(guardaCopias(raizDoProjeto(evento.cwd || process.cwd())));
	} catch (erro) {
		aviso = `alicerce: não deu para guardar a cópia do log de decisões: ${erro.message}`;
	}
	const forcePush = /\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(--force(-with-lease|-if-includes)?(=\S+)?|-[A-Za-z]*f[A-Za-z]*|\+[\w./-]+)(\s|$)/;
	if (forcePush.test(comando)) {
		decide('ask', 'Force-push não se desfaz em branch compartilhada. Confirme antes de seguir.');
	}
	const motivo = pedeConfirmacao(comando, dialeto, evento.cwd || process.cwd());
	if (motivo) decide('ask', motivo);
}

if (ferramenta === 'Agent') checaAgente(entrada, evento.cwd || process.cwd(), evento.transcript_path);

if (aviso) process.stdout.write(JSON.stringify({ systemMessage: aviso }));
process.exit(0);
