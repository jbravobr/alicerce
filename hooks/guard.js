// Hook PreToolUse. Três travas:
// 1. O log de decisões é só de acréscimo: nega Edit e Write nele, e nega todo
//    comando de shell que cita o log e não é uma leitura conhecida nem a
//    chamada literal do script do log. Na dúvida, nega.
// 2. Pede confirmação antes de um force-push.
// 3. Uma chamada Agent leva o worker.md na primeira linha do kickoff, model e effort.
// Falha de leitura da entrada libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');
const path = require('path');
const { raizDoProjeto, guardaCopias, aviso: avisoDosLogs } = require('./logs');

// Aviso ao usuário que acompanha a saída do hook, que é sempre um objeto só.
let aviso = null;

function decide(decisao, motivo) {
	process.stdout.write(JSON.stringify({
		...(aviso ? { systemMessage: aviso } : {}),
		hookSpecificOutput: {
			hookEventName: 'PreToolUse',
			permissionDecision: decisao,
			permissionDecisionReason: motivo,
		},
	}));
	process.exit(0);
}

const SCRIPT = path.join(__dirname, '..', 'scripts', 'log.js');
// O contrato do subagente desta instalação, seja qual for o nome da pasta.
const WORKER = path.join(__dirname, '..', 'worker.md');
const MODELOS = new Set(['opus', 'fable', 'sonnet']);
const ESFORCOS = new Set(['low', 'medium', 'high', 'xhigh']);
const SO_ACRESCIMO = `O log de decisões é só de acréscimo. Grave com: node ${SCRIPT} <logfile> <phase> <decision> <why> <evidence> <result>, com o caminho literal. Para ler, use cat, head, tail, grep, wc, Get-Content ou Select-String. Uma decisão errada recebe uma linha nova que a substitui.`;

// Um caminho de log: decisions.tsv ou .audit/<algo>.tsv, com barra de qualquer tipo.
const NOME = String.raw`(?:decisions\.tsv|\.audit[\\/][^\\/\s"';|&()]+\.tsv)`;
// Cita o log quando o nome não está colado a outra letra, dígito, ponto ou hífen.
const CITA_LOG = new RegExp(String.raw`(?<![\w.-])` + NOME + String.raw`(?![\w.-])`, 'i');
const EH_LOG = new RegExp(String.raw`(?:^|[\\/])` + NOME + '$', 'i');

// Comandos que só leem os argumentos e não escrevem em nenhum deles.
const LEITURA = new Set(['cat', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'wc', 'cut', 'less', 'more', 'diff', 'cmp', 'sha256sum', 'md5sum', 'file', 'stat', 'ls', 'column', 'get-content', 'gc', 'type', 'select-string', 'sls', 'import-csv', 'measure-object', 'get-filehash', 'get-item', 'test-path', 'get-childitem', 'dir']);
// Subcomandos do git que não mexem no arquivo da pasta de trabalho.
const GIT_LEITURA = new Set(['add', 'commit', 'diff', 'log', 'show', 'status', 'blame', 'check-attr', 'ls-files']);
// Substituição de comando e de processo: o que roda dentro não passa pelo parser.
const SUBSTITUI = /\$\(|`|<\(|>\(|\$\{/;
const COPIA = new Set(['cp', 'copy', 'copy-item', 'cpi']);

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
			fechaPalavra();
			redireciona = true;
		} else if (/\s/.test(c)) fechaPalavra();
		else palavra += c;
	}
	fechaSegmento();
	return lista;
}

// `node <o script do log desta instalação>`, pelo caminho resolvido, e mais nada.
function chamaScriptDoLog(p) {
	const programa = path.basename(p[0] || '').toLowerCase().replace(/\.exe$/, '');
	return programa === 'node' && Boolean(p[1]) && path.resolve(p[1]).toLowerCase() === path.resolve(SCRIPT).toLowerCase();
}

function segmentoPermitido(s) {
	if (s.alvos.some((a) => EH_LOG.test(a))) return false;
	const p = s.palavras;
	const programa = (p[0] || '').toLowerCase();
	if (chamaScriptDoLog(p)) return true;
	if (LEITURA.has(programa)) return true;
	if (programa === 'git') return GIT_LEITURA.has((p[1] || '').toLowerCase()) && !p.some((x) => x.startsWith('--output'));
	if (COPIA.has(programa)) return !EH_LOG.test(p[p.length - 1] || '');
	return false;
}

function escreveNoLog(comando) {
	if (CITA_LOG.test(comando) && SUBSTITUI.test(comando)) return true;
	return segmentos(comando).some((s) => {
		const texto = [...s.palavras, ...s.alvos].join(' ');
		return CITA_LOG.test(texto) && !segmentoPermitido(s);
	});
}

function checaAgente(entrada) {
	if (entrada.subagent_type === 'fork') return;
	const falta = [];
	const primeira = String(entrada.prompt || '').split('\n').find((l) => l.trim() !== '') || '';
	const normal = (s) => s.replace(/\\/g, '/').toLowerCase();
	if (!normal(primeira).includes(normal(WORKER))) falta.push('a primeira linha do kickoff com o worker.md');
	// A política de subagentes do CLAUDE.md: opus, fable ou sonnet, e nenhum papel acima de xhigh.
	if (!entrada.model) falta.push('model');
	else if (!MODELOS.has(String(entrada.model).toLowerCase())) falta.push(`model da política (${[...MODELOS].join(', ')}), não ${entrada.model}`);
	if (!entrada.effort) falta.push('effort');
	else if (!ESFORCOS.has(String(entrada.effort).toLowerCase())) falta.push(`effort até xhigh (${[...ESFORCOS].join(', ')}), não ${entrada.effort}`);
	if (falta.length) {
		decide('deny', `Chamada Agent fora da regra: falta ${falta.join(', ')}. A primeira linha do kickoff é "Leia ${WORKER} antes de qualquer outra coisa." Passe model e effort conforme a seção Subagentes do CLAUDE.md.`);
	}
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
	const caminho = String(entrada.file_path || '').replace(/\\/g, '/');
	if (EH_LOG.test(caminho)) decide('deny', SO_ACRESCIMO);
}

if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
	const comando = String(entrada.command || '');
	if (escreveNoLog(comando)) decide('deny', SO_ACRESCIMO);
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
}

if (ferramenta === 'Agent') checaAgente(entrada);

if (aviso) process.stdout.write(JSON.stringify({ systemMessage: aviso }));
process.exit(0);
