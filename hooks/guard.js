// Hook PreToolUse. Três travas:
// 1. O log de decisões é só de acréscimo: nega Edit e Write nele, e nega todo
//    comando de shell que cita o log e não é uma leitura conhecida nem a
//    chamada literal do script do log. Na dúvida, nega.
// 2. Pede confirmação antes de um force-push.
// 3. Uma chamada Agent leva model da política e o papel na primeira linha do
//    prompt. O effort sai do papel (papeis.js) e substitui o pedido. O
//    worker.md chega ao subagente pelo hook SubagentStart.
// Falha de leitura da entrada libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');
const { raizDoProjeto, logsDe, guardaCopias, aviso: avisoDosLogs } = require('./logs');
const { decidePapel } = require('./papeis');
const { SUBSTITUICAO_DE_COMANDO_OU_PROCESSO, NOME_LOG, EH_LOG, LEITURA, SCRIPT_DO_LOG: SCRIPT, le, subcomandoGit, chamaScriptDoLog } = require('./comando');

// Aviso ao usuário que acompanha a saída do hook, que é sempre um objeto só.
let aviso = null;

function decide(decisao, motivo, updatedInput) {
	process.stdout.write(JSON.stringify({
		...(aviso ? { systemMessage: aviso } : {}),
		hookSpecificOutput: {
			hookEventName: 'PreToolUse',
			permissionDecision: decisao,
			permissionDecisionReason: motivo,
			...(updatedInput ? { updatedInput } : {}),
		},
	}));
	process.exit(0);
}

const MODELOS = new Set(['opus', 'fable', 'sonnet']);
const SO_ACRESCIMO = `O log de decisões é só de acréscimo. Grave com: node ${SCRIPT} <logfile> <phase> <decision> <why> <evidence> <result>, com o caminho literal. Para ler, use cat, head, tail, grep, wc, Get-Content ou Select-String. Uma decisão errada recebe uma linha nova que a substitui.`;

// Cita o log quando o nome não está colado a outra letra, dígito, ponto ou hífen.
const CITA_LOG = new RegExp(String.raw`(?<![\w.-])` + NOME_LOG + String.raw`(?![\w.-])`, 'i');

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

// As linhas de todos os logs de decisões do projeto, como { ts, phase, result }.
// Log ausente ou ilegível não tem linhas.
function linhasDosLogs(cwd) {
	const linhas = [];
	for (const log of logsDe(raizDoProjeto(cwd))) {
		try {
			for (const linha of fs.readFileSync(log, 'utf8').split('\n')) {
				const celulas = linha.split('\t');
				linhas.push({ ts: celulas[0].trim(), phase: celulas[1] || '', result: celulas[5] || '' });
			}
		} catch {
			// A escala que cita este log é negada.
		}
	}
	return linhas;
}

function checaAgente(entrada, cwd) {
	if (entrada.subagent_type === 'fork') return;
	const papel = decidePapel(String(entrada.prompt || ''), entrada.effort, linhasDosLogs(cwd));
	const erros = [];
	// A política de subagentes (regras/sessao-2.md): opus, fable ou sonnet.
	if (!entrada.model) erros.push('falta model');
	else if (!MODELOS.has(String(entrada.model).toLowerCase())) erros.push(`model da política (${[...MODELOS].join(', ')}), não ${entrada.model}`);
	if (papel.tipo === 'nega') erros.push(papel.motivo);
	if (erros.length) {
		decide('deny', `Chamada Agent fora da regra: ${erros.join('; ').replace(/\.$/, '')}. Veja a seção Subagentes das regras do alicerce.`);
	}
	const notas = (papel.reescreveu ? ` (reescrito de ${entrada.effort || 'ausente'})` : '') + (papel.escalou ? ' (escala)' : '');
	aviso = `alicerce: papel ${papel.papel} -> ${entrada.model}/${papel.effort}${notas}`;
	decide('allow', `Papel ${papel.papel}: effort ${papel.effort} pela tabela de papéis do alicerce.`, { ...entrada, effort: papel.effort });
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
	if (escreveNoLog(comando, ferramenta === 'PowerShell' ? 'powershell' : 'bash')) decide('deny', SO_ACRESCIMO);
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

if (ferramenta === 'Agent') checaAgente(entrada, evento.cwd || process.cwd());

if (aviso) process.stdout.write(JSON.stringify({ systemMessage: aviso }));
process.exit(0);
