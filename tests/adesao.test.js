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
const gastou = { type: 'assistant', message: { id: 'm1', model: 'claude-opus-5-5', usage: { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 4 }, content: [] } };
const citaFork = { type: 'assistant', message: { content: [{ type: 'text', text: '<fork-boilerplate> citado' }] } };
const semTexto = { type: 'user', message: { content: [{ type: 'text' }, null] } };
const zerada = { type: 'assistant', message: { ...gastou.message, usage: { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 } } };
sessao(path.join('a', 'subagents', 'agent-2'), [{ type: 'user', message: { content: 'Papel: localizacao\nache x. <fork-boilerplate> Your directive: Papel: revisao' } }, gastou, gastou, zerada, citaFork, usa('Read', { file_path: 's.js' })]);
sessao(path.join('retomada', 'subagents', 'agent-2'), [{ type: 'user', message: { content: 'Papel: localizacao\nache x' } }, gastou, citaFork, semTexto]);
let linhas = 0;
const resposta = (id, model, [i, cw, cr, o]) => ({ type: 'assistant', uuid: `u${++linhas}`, message: { id, model, usage: { input_tokens: i, cache_creation_input_tokens: cw, cache_read_input_tokens: cr, output_tokens: o }, content: [] } });
sessao('tok', [resposta('p1', 'claude-opus-5-5', [1, 0, 10, 2]), resposta('p1', 'claude-opus-5-5', [1, 0, 10, 50]), resposta('p2', 'claude-fable-5-2', [2, 5, 20, 7]), resposta('p3', 'claude-opus-5-5', [1, 0, 10, 5]), resposta('p3', 'claude-opus-5-5', [0, 4, 0, 0]), resposta('p3', 'claude-opus-5-5', [0, 0, 0, 0]), resposta('p4', 'claude-opus-5-5', [true, [7], Infinity, '3']), resposta('p5', 'claude-opus-5-5', [0, 0, 0, { valueOf: 1, toString: 1 }]), { type: 'user', message: { content: [{ type: 'text', text: '<fork-boilerplate> na sessão principal' }] } }, resposta('s1', '<synthetic>', [0, 0, 0, 0])]);
const pede = (texto) => ({ type: 'user', message: { content: texto } });
const diretiva = (papel) => ({ type: 'user', message: { content: [{ type: 'tool_result', content: '' }, { type: 'text', text: `<fork-boilerplate>\nx\n</fork-boilerplate>\n\nYour directive: Papel: ${papel}\ncite Your directive: Papel: mecanica` }] } });
sessao(path.join('tok', 'subagents', 'agent-f'), [resposta('p1', 'claude-opus-5-5', [1, 0, 10, 50]), diretiva('revisao'), resposta('r1', 'claude-opus-5-5', [1, 1, 1, 1])]);
const doPai = [pede('Papel: desenho\nx'), resposta('d2', 'claude-sonnet-5-5', [0, 0, 0, 9]), usa('Agent', { prompt: 'Papel: verificacao\ny' }), pede('Papel: mecanica\nsegunda mensagem'), resposta('d3', 'claude-sonnet-5-5', [0, 0, 0, 1])];
sessao(path.join('tok', 'subagents', 'agent-a'), [...doPai, diretiva('verificacao'), resposta('v1', 'claude-opus-5-5', [0, 0, 0, 3])]);
sessao(path.join('tok', 'subagents', 'agent-d'), doPai);
sessao(path.join('tok', 'subagents', 'agent-x'), [pede('Papel: constructor\nx'), resposta('x1', 'claude-opus-5-5', [0, 0, 0, 6]), resposta('x2', { toString: 1 }, [0, 0, 0, 1]), { type: 'user', message: { content: [{ type: 'text', text: { toString: 1 } }] } }]);
sessao(path.join('tok', 'subagents', 'agent-e'), [...doPai, diretiva('verificacao'), resposta('v1', 'claude-opus-5-5', [0, 0, 0, 3]), diretiva('prosa'), resposta('e1', 'claude-opus-5-5', [0, 0, 0, 2])]);
sessao('antes-do-corte', [resposta('velha', 'claude-opus-5-5', [9, 9, 9, 9])], '2025-01-01T00:00:00.000Z');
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
fs.writeFileSync(path.join(raiz, 'proj', 'cru.jsonl'), `{"type":"assistant","timestamp":"${T}","message":{"id":"inf","model":"claude-haiku-5-5","usage":{"input_tokens":1,"output_tokens":1e999}}}\n{"type":"user","timestamp":"${T}","message":{"id":"u","model":"claude-haiku-5-5","usage":{"input_tokens":5}}}\n`);

const r = spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01', '--json'], { encoding: 'utf8' });
espera('sai com 0', String(r.status), '0');
const m = JSON.parse(r.stdout);
espera('sessões no período', String(m.sessoes), '7');
espera('chamadas Agent, sem as copiadas pelo fork', String(m.agente.chamadas), '8');
espera('revisão: sessões que commitaram', String(m.revisao.sessoesQueCommitaram), '2');
espera('revisão: commitaram com comment-sicko', String(m.revisao.comCommentSicko), '1');
espera('revisão: commitaram com painel no mesmo prompt', String(m.revisao.comPainel), '1');
espera('subagentes com as regras injetadas', `${m.subagentes.comRegras}/${m.subagentes.total}`, '1/8');
const ordenado = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).sort()));
espera('tokens por papel e modelo', ordenado(m.tokens), ordenado({
	'principal/claude-opus-5-5': { respostas: 4, entrada: 2, escritaCache: 4, leituraCache: 20, saida: 55 },
	'principal/claude-fable-5-2': { respostas: 1, entrada: 2, escritaCache: 5, leituraCache: 20, saida: 7 },
	'revisao/claude-opus-5-5': { respostas: 1, entrada: 1, escritaCache: 1, leituraCache: 1, saida: 1 },
	'desenho/claude-sonnet-5-5': { respostas: 2, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 10 },
	'verificacao/claude-opus-5-5': { respostas: 1, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 3 },
	'prosa/claude-opus-5-5': { respostas: 1, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 2 },
	'sem papel/claude-opus-5-5': { respostas: 1, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 6 },
	'sem papel/sem modelo': { respostas: 1, entrada: 0, escritaCache: 0, leituraCache: 0, saida: 1 },
	'principal/claude-haiku-5-5': { respostas: 1, entrada: 1, escritaCache: 0, leituraCache: 0, saida: 0 },
	'localizacao/claude-opus-5-5': { respostas: 1, entrada: 1, escritaCache: 2, leituraCache: 3, saida: 4 },
}));
espera('com model', String(m.agente.comModel), '6');
espera('com effort', String(m.agente.comEffort), '6');
espera('Agent negadas', String(m.agente.negadas), '1');
espera('sessões que editaram', String(m.sessoesQueEditaram), '2');
espera('editaram e gravaram', String(m.sessoesQueEditaramComLinha), '1');
espera('escritas negadas', String(m.escritasNegadas), '1');
espera('logs restaurados', String(m.logsRestaurados), '1');
espera('paradas devolvidas', String(m.paradasDevolvidas), '1');
const t = spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01'], { encoding: 'utf8' });
espera('texto: percentual de subagentes com regras', String(/com as regras 1 de 8 \(13%\)/.test(t.stdout)), 'true');
espera('texto: linha de tokens', String(t.stdout.includes('tokens principal/claude-opus-5-5: 4 respostas; entrada 2, escrita de cache 4, leitura de cache 20, saída 55')), 'true');
const comCorte = path.join(raiz, 'corte', 'sessao', 'subagents', 'agent-c.jsonl');
fs.mkdirSync(path.dirname(comCorte), { recursive: true });
fs.writeFileSync(comCorte, [{ type: 'user', timestamp: '2025-12-31T23:59:00.000Z', message: { content: 'Papel: revisao\nx' } }, { ...resposta('c1', 'claude-opus-5-5', [1, 1, 1, 1]), timestamp: T }].map((e) => JSON.stringify(e)).join('\n'));
const corte = JSON.parse(spawnSync('node', [SCRIPT, '--projetos', path.dirname(path.dirname(path.dirname(comCorte))), '--desde', '2026-01-01', '--json'], { encoding: 'utf8' }).stdout);
espera('--desde depois do prompt mantém o papel', Object.keys(corte.tokens).join(','), 'revisao/claude-opus-5-5');
const comTestes = JSON.parse(spawnSync('node', [SCRIPT, '--projetos', raiz, '--desde', '2026-01-01', '--json', '--com-testes'], { encoding: 'utf8' }).stdout);
espera('--com-testes: inclui a sessão de teste', `${comTestes.sessoes}/${comTestes.agente.chamadas}/${comTestes.sessoesQueEditaram}`, '8/9/3');

fs.rmSync(raiz, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
