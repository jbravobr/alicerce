// Prova da medição de adesão com transcripts sintéticos. Uso: node tests/adesao.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'adesao.js');
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-adesao-'));
const T = '2026-06-01T10:00:00.000Z';
const usa = (name, input) => ({ type: 'assistant', timestamp: T, message: { content: [{ type: 'tool_use', name, input }] } });
const resultado = (texto) => ({ type: 'user', timestamp: T, message: { content: [{ type: 'tool_result', content: texto }] } });
const bloqueio = (hookEvent, texto) => ({ type: 'attachment', timestamp: T, attachment: { type: 'hook_blocking_error', hookName: `${hookEvent}:x`, hookEvent, blockingError: { blockingError: texto } } });
function sessao(nome, entradas, quando = T, projeto = 'proj') {
	const arquivo = path.join(raiz, projeto, `${nome}.jsonl`);
	fs.mkdirSync(path.dirname(arquivo), { recursive: true });
	fs.writeFileSync(arquivo, entradas.map((e) => JSON.stringify({ ...e, timestamp: quando })).join('\n') + '\n');
}

sessao('a', [
	usa('Agent', { prompt: 'Leia /h/.claude/alicerce/worker.md antes de qualquer outra coisa.\nx', model: 'opus', effort: 'xhigh' }),
	usa('Agent', { prompt: 'sem kickoff' }),
	resultado('PreToolUse:Agent hook error: Chamada Agent fora da regra: falta model'),
	usa('Edit', { file_path: 'a.js' }),
	usa('Bash', { command: 'node /h/.claude/alicerce/scripts/log.js decisions.tsv f d w e r' }),
]);
sessao('b', [
	usa('Write', { file_path: 'b.js' }),
	resultado('PreToolUse:Bash hook error: O log de decisões é só de acréscimo. Grave com: ...'),
	bloqueio('PostToolUse', 'O comando alterou ou apagou linhas do log de decisões. O hook restaurou: decisions.tsv'),
	bloqueio('Stop', 'Esta sessão editou arquivos de x e não gravou nenhuma linha no log de decisões.'),
]);
// Texto que só cita as marcas, como a leitura de um arquivo de teste, não conta.
sessao('c', [
	usa('Read', { file_path: 'c.js' }),
	resultado("espera('x', 'Chamada Agent fora da regra', 'O log de decisões é só de acréscimo', 'O hook restaurou')"),
	{ type: 'user', message: { content: 'não gravou nenhuma linha no log de decisões' } },
]);
sessao('antiga', [usa('Edit', { file_path: 'z.js' })], '2025-01-01T00:00:00.000Z');
// Subagente que edita conta nas chamadas, não nas sessões que editaram.
sessao(path.join('a', 'subagents', 'agent-1'), [usa('Edit', { file_path: 's.js' }), { type: 'attachment', attachment: { type: 'hook_additional_context', hookName: 'SubagentStart', hookEvent: 'SubagentStart', content: ['# Alicerce (continuação)', 'Você trabalha para o operador. O operador é a pessoa'] } }]);
sessao(path.join('a', 'subagents', 'agent-2'), [usa('Read', { file_path: 's.js' })]);
// Sessão de teste de ponta a ponta fica de fora sem --com-testes.
sessao('e2e', [usa('Agent', { prompt: 'x' }), usa('Edit', { file_path: 'e.js' })], T, 'C--Temp-alicerce-e2e-abc');
sessao('rev1', [
	usa('Agent', { subagent_type: 'alicerce:comment-sicko', prompt: 'p', model: 'opus', effort: 'high' }),
	usa('Agent', { prompt: 'revise X', model: 'fable', effort: 'high' }),
	usa('Agent', { prompt: 'revise X', model: 'opus', effort: 'high' }),
	usa('Bash', { command: 'git add a.js && git commit -m x' }),
]);
sessao('rev2', [
	usa('Agent', { prompt: 'revise X', model: 'fable', effort: 'high' }),
	usa('Agent', { prompt: 'revise Y', model: 'opus', effort: 'high' }),
	usa('PowerShell', { command: 'git commit -am x' }),
]);
fs.writeFileSync(path.join(raiz, 'proj', 'quebrado.jsonl'), 'não é json\n');

const r = spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01', '--json'], { encoding: 'utf8' });
espera('sai com 0', String(r.status), '0');
const m = JSON.parse(r.stdout);
espera('sessões no período', String(m.sessoes), '5');
espera('chamadas Agent', String(m.agente.chamadas), '7');
espera('revisão: sessões que commitaram', String(m.revisao.sessoesQueCommitaram), '2');
espera('revisão: commitaram com comment-sicko', String(m.revisao.comCommentSicko), '1');
espera('revisão: commitaram com painel no mesmo prompt', String(m.revisao.comPainel), '1');
espera('subagentes com as regras injetadas', `${m.subagentes.comRegras}/${m.subagentes.total}`, '1/2');
espera('com model', String(m.agente.comModel), '6');
espera('com effort', String(m.agente.comEffort), '6');
espera('Agent negadas', String(m.agente.negadas), '1');
espera('sessões que editaram', String(m.sessoesQueEditaram), '2');
espera('editaram e gravaram', String(m.sessoesQueEditaramComLinha), '1');
espera('escritas negadas', String(m.escritasNegadas), '1');
espera('logs restaurados', String(m.logsRestaurados), '1');
espera('paradas devolvidas', String(m.paradasDevolvidas), '1');
const t = spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01'], { encoding: 'utf8' });
espera('texto: percentual de subagentes com regras', String(/com as regras 1 de 2 \(50%\)/.test(t.stdout)), 'true');
const comTestes = JSON.parse(spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01', '--json', '--com-testes'], { encoding: 'utf8' }).stdout);
espera('--com-testes: inclui a sessão de teste', `${comTestes.sessoes}/${comTestes.agente.chamadas}/${comTestes.sessoesQueEditaram}`, '6/8/3');

fs.rmSync(raiz, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
