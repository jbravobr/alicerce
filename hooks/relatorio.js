const fs = require('fs');
const path = require('path');
const { lePapel } = require('./papeis');
const { leRelatorio, faltasDoRelatorio, respostasDasEntregas, entregasDe, relatorioDe, textoDe } = require('./achado');

const SICKO = 'alicerce:comment-sicko';
const MARCA = 'Relatório de revisão fora do formato do alicerce';
const RECUSAS = 2;

function sai(objeto) {
	if (objeto) process.stdout.write(JSON.stringify(objeto));
	process.exit(0);
}

try {
	const evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	if (!evento.agent_id || evento.agent_type === SICKO || evento.agent_type === 'fork') sai();
	const transcript = evento.agent_transcript_path || path.join(String(evento.transcript_path).replace(/\.jsonl$/, ''), 'subagents', `agent-${evento.agent_id}.jsonl`);
	const entradas = fs.readFileSync(transcript, 'utf8').split('\n').filter(Boolean).flatMap((l) => {
		try {
			return [JSON.parse(l)];
		} catch {
			return [];
		}
	});
	const doUsuario = entradas.filter((e) => e.type === 'user').map((e) => textoDe(e.message?.content));
	if (lePapel(doUsuario[0] || '').papel !== 'revisao') sai();
	const naEntrega = evento.hook_event_name === 'PreToolUse';
	if (naEntrega ? respostasDasEntregas(entradas).some((r) => r.entregue) : entregasDe(entradas).length) sai();
	const faltas = faltasDoRelatorio(leRelatorio(naEntrega ? evento.tool_input?.message ?? '' : evento.last_assistant_message || relatorioDe(entradas)));
	if (!faltas.length) sai();
	const recusas = [...respostasDasEntregas(entradas).filter((r) => r.erro).map((r) => r.texto), ...doUsuario.slice(1)].filter((t) => t.includes(MARCA));
	if (recusas.length >= RECUSAS) {
		sai({ systemMessage: `alicerce: o revisor ${evento.agent_id} entregou o relatório fora do formato depois de ${RECUSAS} recusas (${faltas.join('; ')}). O relatório conta como reprovação, e a próxima correção roda em opus.` });
	}
	const razao = `${MARCA}: ${faltas.join('; ')}. Entregue o relatório inteiro de novo, no formato da seção Relatório de revisão das suas regras. Não invente: a correção que você não conferiu é "Correção: em aberto", e o achado sem teste é "Teste: nenhum".`;
	sai(naEntrega ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: razao } } : { decision: 'block', reason: razao });
} catch (erro) {
	sai({ systemMessage: `alicerce relatório: o formato do relatório de revisão não foi conferido (${erro.message})` });
}
