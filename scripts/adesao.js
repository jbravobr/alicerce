// Mede, nos transcripts do Claude Code, quanto as regras do alicerce são
// cumpridas e quanto os hooks precisaram agir. Só conta: não interpreta.
// Uso: node scripts/adesao.js [--desde AAAA-MM-DD] [--projetos PASTA] [--json]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { PAPEIS, lePapel } = require('../hooks/papeis');

function argumento(nome, padrao) {
	const i = process.argv.indexOf(nome);
	return i > 0 ? process.argv[i + 1] : padrao;
}

const PROJETOS = argumento('--projetos', path.join(os.homedir(), '.claude', 'projects'));
const DESDE = Date.parse(argumento('--desde', '1970-01-01'));

const COM_TESTES = process.argv.includes('--com-testes');

// O que os hooks deixam no transcript, no formato que o harness grava. Texto
// que só cita estas frases, como a leitura de um arquivo, não casa.
const NEGOU = /^PreToolUse:\w+ hook error: (Chamada Agent fora da regra|O log de decisões é só de acréscimo)/;
function bloqueioDeHook(e, evento, frase) {
	const a = e.attachment;
	return e.type === 'attachment' && a?.type === 'hook_blocking_error' && a.hookEvent === evento && String(a.blockingError?.blockingError || '').includes(frase);
}
// Como o harness grava, no transcript do subagente, o texto do hook SubagentStart:
// um attachment hook_additional_context com uma lista de textos.
function regrasInjetadas(e) {
	const a = e.attachment;
	return e.type === 'attachment' && a?.type === 'hook_additional_context' && a.hookEvent === 'SubagentStart' && [].concat(a.content || []).join('\n').includes('Você trabalha para o operador');
}
// Projetos criados por tests/e2e.js, que violam as regras de propósito.
const DE_TESTE = /alicerce-e2e-/;
const SCRIPT_DO_LOG = /[\\/]scripts[\\/]log\.(?:js|ps1)\b/;
const GIT_COMMIT = /\bgit\b[^\n;|&]*\bcommit\b/;

function papelDoPrompt(prompt, deFork) {
	const { papel } = lePapel(deFork ? prompt.split('Your directive:').slice(1).join('Your directive:') : prompt);
	return Object.hasOwn(PAPEIS, papel) ? papel : 'sem papel';
}

function temPainel(chamadas) {
	const modelos = new Map();
	for (const c of chamadas) modelos.set(c.prompt, (modelos.get(c.prompt) || new Set()).add(String(c.model).toLowerCase()));
	return [...modelos.values()].some((s) => s.has('fable') && s.has('opus'));
}

function transcripts(pasta) {
	const lista = [];
	(function anda(p) {
		for (const e of fs.readdirSync(p, { withFileTypes: true })) {
			const f = path.join(p, e.name);
			if (e.isDirectory()) anda(f);
			else if (f.endsWith('.jsonl')) lista.push(f);
		}
	})(pasta);
	return lista;
}

const texto = (b) => (typeof b.text === 'string' ? b.text : '');

function blocos(entrada) {
	const c = entrada.message?.content;
	return Array.isArray(c) ? c.filter((b) => b && typeof b === 'object') : typeof c === 'string' ? [{ type: 'text', text: c }] : [];
}

const m = {
	sessoes: 0,
	agente: { chamadas: 0, comModel: 0, comEffort: 0, negadas: 0 },
	subagentes: { total: 0, comRegras: 0 },
	sessoesQueEditaram: 0,
	sessoesQueEditaramComLinha: 0,
	escritasNegadas: 0,
	logsRestaurados: 0,
	paradasDevolvidas: 0,
	revisao: { sessoesQueCommitaram: 0, comCommentSicko: 0, comPainel: 0 },
	tokens: {},
};

const CAMPOS = { entrada: 'input_tokens', escritaCache: 'cache_creation_input_tokens', leituraCache: 'cache_read_input_tokens', saida: 'output_tokens' };
// O transcript repete a resposta em várias linhas, com a saída parcial antes da final, e uma sessão retomada copia as da original.
const respostas = new Map();

for (const arquivo of transcripts(PROJETOS)) {
	if (!COM_TESTES && DE_TESTE.test(path.relative(PROJETOS, arquivo))) continue;
	const deSubagente = /[\\/]subagents[\\/]/.test(arquivo);
	let editou = false;
	let gravou = false;
	let contou = false;
	let recebeuRegras = false;
	let commitou = false;
	let sicko = false;
	const chamadas = [];
	let papel = deSubagente ? null : 'principal';
	const entradas = [];
	for (const linha of fs.readFileSync(arquivo, 'utf8').split('\n')) {
		try {
			if (linha) entradas.push(JSON.parse(linha));
		} catch {}
	}
	const diretivaDoFork = deSubagente ? entradas.findLastIndex((e) => e.type === 'user' && blocos(e).some((b) => b.type === 'text' && texto(b).startsWith('<fork-boilerplate>'))) : -1;
	for (const e of entradas.slice(Math.max(diretivaDoFork, 0))) {
		if (papel === null && e.type === 'user') papel = papelDoPrompt(blocos(e).map(texto).join('\n'), diretivaDoFork >= 0);
		if (!(Date.parse(e.timestamp) >= DESDE)) continue;
		contou = true;
		if (bloqueioDeHook(e, 'Stop', 'não gravou nenhuma linha no log de decisões')) m.paradasDevolvidas++;
		if (bloqueioDeHook(e, 'PostToolUse', 'O hook restaurou')) m.logsRestaurados++;
		if (regrasInjetadas(e)) recebeuRegras = true;
		if (e.type === 'assistant' && e.message?.usage && e.message.model !== '<synthetic>') {
			const id = e.message.id || e.uuid;
			if (!respostas.has(id)) respostas.set(id, { papel: papel || 'sem papel', model: typeof e.message.model === 'string' ? e.message.model : 'sem modelo', entrada: 0, escritaCache: 0, leituraCache: 0, saida: 0 });
			const r = respostas.get(id);
			for (const [campo, chave] of Object.entries(CAMPOS)) r[campo] = Math.max(r[campo], Number.isFinite(e.message.usage[chave]) ? e.message.usage[chave] : 0);
		}
		for (const b of blocos(e)) {
			if (b.type === 'tool_use') {
				const i = b.input || {};
				if (b.name === 'Agent' || b.name === 'Task') {
					m.agente.chamadas++;
					if (i.model) m.agente.comModel++;
					if (i.effort) m.agente.comEffort++;
					if (i.subagent_type === 'alicerce:comment-sicko') sicko = true;
					else chamadas.push(i);
				}
				if (['Edit', 'Write', 'NotebookEdit'].includes(b.name)) editou = true;
				if (['Bash', 'PowerShell'].includes(b.name) && SCRIPT_DO_LOG.test(String(i.command || ''))) gravou = true;
					if (['Bash', 'PowerShell'].includes(b.name) && GIT_COMMIT.test(String(i.command || ''))) commitou = true;
			}
			if (b.type === 'tool_result') {
				const r = typeof b.content === 'string' ? b.content : (Array.isArray(b.content) ? b.content.map((x) => x.text || '').join('') : '');
				const negou = r.match(NEGOU);
				if (negou && negou[1].startsWith('Chamada Agent')) m.agente.negadas++;
				if (negou && negou[1].startsWith('O log')) m.escritasNegadas++;
			}
		}
	}
	if (contou && deSubagente) {
		m.subagentes.total++;
		if (recebeuRegras) m.subagentes.comRegras++;
	}
	// A regra de registro vale para a sessão principal; o subagente responde a ela.
	if (!contou || deSubagente) continue;
	m.sessoes++;
	if (editou) {
		m.sessoesQueEditaram++;
		if (gravou) m.sessoesQueEditaramComLinha++;
	}
	if (commitou) {
		m.revisao.sessoesQueCommitaram++;
		if (sicko) m.revisao.comCommentSicko++;
		if (temPainel(chamadas)) m.revisao.comPainel++;
	}
}

for (const r of respostas.values()) {
	const t = (m.tokens[`${r.papel}/${r.model}`] ||= { respostas: 0, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 0 });
	t.respostas++;
	for (const campo of Object.keys(CAMPOS)) t[campo] += r[campo];
}

if (process.argv.includes('--json')) {
	process.stdout.write(JSON.stringify(m) + '\n');
} else {
	const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
	const a = m.agente;
	console.log(`transcripts com atividade: ${m.sessoes}`);
	console.log(`subagentes: ${m.subagentes.total}; com as regras ${m.subagentes.comRegras} de ${m.subagentes.total} (${pct(m.subagentes.comRegras, m.subagentes.total)})`);
	console.log(`chamadas Agent: ${a.chamadas}; com model ${a.comModel} (${pct(a.comModel, a.chamadas)}), com effort ${a.comEffort} (${pct(a.comEffort, a.chamadas)}); negadas pelo hook ${a.negadas}`);
	console.log(`transcripts que editaram: ${m.sessoesQueEditaram}; com chamada ao script do log ${m.sessoesQueEditaramComLinha} (${pct(m.sessoesQueEditaramComLinha, m.sessoesQueEditaram)})`);
	const r = m.revisao;
	console.log(`transcripts que commitaram: ${r.sessoesQueCommitaram}; com comment-sicko ${r.comCommentSicko} (${pct(r.comCommentSicko, r.sessoesQueCommitaram)}), com painel no mesmo prompt ${r.comPainel} (${pct(r.comPainel, r.sessoesQueCommitaram)})`);
	console.log(`escritas no log negadas: ${m.escritasNegadas}; logs restaurados: ${m.logsRestaurados}; paradas devolvidas pelo Stop: ${m.paradasDevolvidas}`);
	for (const [quem, t] of Object.entries(m.tokens)) console.log(`tokens ${quem}: ${t.respostas} respostas; entrada ${t.entrada}, escrita de cache ${t.escritaCache}, leitura de cache ${t.leituraCache}, saída ${t.saida}`);
}
