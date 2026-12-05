const fs = require('fs');
const path = require('path');
const { CATEGORIAS, PRINCIPAL, arquivoDoFechamento, grava } = require('../scripts/fechamento');

const MUDA_ESTADO = new Set(['Edit', 'Write', 'NotebookEdit', 'Bash', 'PowerShell']);
const SCRIPT = path.join(__dirname, '..', 'scripts', 'fechamento.js').replace(/\\/g, '/');
const TABELA = '| Fechamento | Item | Motivo |';
const PROPRIO_BLOQUEIO = 'e não gravou depois disso o fechamento de:';

function sai(objeto) {
	if (objeto) process.stdout.write(JSON.stringify(objeto));
	process.exit(0);
}

function linhasJson(arquivo) {
	if (!arquivo || !fs.existsSync(arquivo)) return [];
	return fs.readFileSync(arquivo, 'utf8').split('\n').flatMap((l) => {
		try {
			const lida = JSON.parse(l);
			return lida && typeof lida === 'object' ? [lida] : [];
		} catch {
			return [];
		}
	});
}

function fechamentoAtual(usos, itens) {
	const eventos = [...usos.map((ts) => ({ ts })), ...itens].sort((a, b) => a.ts - b.ts);
	let i = eventos.length - 1;
	while (i >= 0 && (eventos[i].categoria || eventos[i + 1]?.categoria)) i--;
	return eventos.slice(i + 1).filter((e) => e.categoria);
}

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch (erro) {
	sai({ systemMessage: `alicerce fechamento: entrada ilegível, o fechamento do turno não foi conferido (${erro.message})` });
}

try {
	const sessao = evento.session_id;
	const subagente = evento.hook_event_name === 'SubagentStop';
	const agente = subagente ? evento.agent_id : PRINCIPAL;
	if (!sessao || !agente) sai();
	const transcript = subagente ? evento.agent_transcript_path || path.join(String(evento.transcript_path).replace(/\.jsonl$/, ''), 'subagents', `agent-${agente}.jsonl`) : evento.transcript_path;
	const entradas = linhasJson(transcript);
	const usos = entradas
		.filter((e) => e.type === 'assistant' && Array.isArray(e.message?.content) && e.message.content.some((b) => b?.type === 'tool_use' && MUDA_ESTADO.has(b.name)))
		.map((e) => Date.parse(e.timestamp))
		.filter(Number.isFinite);
	if (!usos.length) sai();
	const arquivo = arquivoDoFechamento(evento.cwd || process.cwd());
	const itens = linhasJson(arquivo)
		.filter((r) => r.sessao === sessao && r.agente === agente && CATEGORIAS.includes(r.categoria))
		.map((r) => ({ ...r, ts: Date.parse(r.ts) }))
		.filter((r) => Number.isFinite(r.ts));
	const atual = fechamentoAtual(usos, itens);
	const faltam = CATEGORIAS.filter((c) => !atual.some((i) => i.categoria === c));
	if (!faltam.length) sai();
	const desdeAResposta = entradas.slice(entradas.findLastIndex((e) => e.type === 'assistant') + 1);
	const bloqueouAntes = desdeAResposta.some((e) => e.type === 'user' && typeof e.message?.content === 'string' && e.message.content.startsWith('Stop hook feedback:') && e.message.content.includes(PROPRIO_BLOQUEIO));
	if (evento.stop_hook_active && bloqueouAntes) {
		for (const categoria of faltam) grava(arquivo, { sessao, agente, categoria, item: 'não declarado', motivo: 'o agente parou duas vezes sem gravar' });
		sai({ systemMessage: `alicerce: o turno de ${agente} terminou sem o fechamento de ${faltam.join(', ')}. O hook gravou "não declarado" em ${arquivo}.` });
	}
	sai({
		decision: 'block',
		reason: `Este turno usou Edit, Write, NotebookEdit, Bash ou PowerShell ${PROPRIO_BLOQUEIO} ${faltam.join(', ')}. Grave por último, depois do log de decisões, um comando por item do que você não fez, do que deduziu e do que pulou ou deixou para trás: \`node "${SCRIPT}" ${sessao} ${agente} <${CATEGORIAS.join('|')}> "<item>" "<motivo>"\`. Categoria sem item leva o item nenhum. Depois mostre os itens na resposta final, na tabela \`${TABELA}\`.`,
	});
} catch (erro) {
	sai({ systemMessage: `alicerce fechamento: o fechamento do turno não foi conferido (${erro.message})` });
}
