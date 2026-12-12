const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { faltasDoRelatorio, leRelatorio, ehLeve, temCorrecaoFechada, relatorioDe } = require(path.join(HOOKS, 'achado.js'));
const { correcaoReprovada, evento } = require(path.join(HOOKS, 'portao.js'));
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

const CAMPOS = { Local: 'a.js:1', Comando: '`node t.js`', Saída: '1, esperado 2', Correção: 'troque `1` por `2`', Teste: '`t.js`, caso x', Gravidade: 'média' };
const achado = (campos = {}, n = 1) => `### Achado ${n}: soma errada\n${Object.entries({ ...CAMPOS, ...campos }).filter(([, v]) => v !== null).map(([k, v]) => `- **${k}:** ${v}`).join('\n')}\n`;
const rel = (achados, resumo) => `Objetivo: x\n\n${achados.join('\n')}\n## Conferido\nnada\n\nGravidade: ${resumo}\n`;
const faltas = (t) => faltasDoRelatorio(leRelatorio(t)).join('; ');
const vale = (t) => String(faltas(t) === '');

espera('formato: achado completo', faltas(rel([achado()], 'média')), '');
espera('formato: sem achado', faltas('Tudo certo.\n\nGravidade: nenhuma'), '');
espera('formato: fim de linha CRLF', faltas(rel([achado()], 'média').replace(/\n/g, '\r\n')), '');
for (const campo of Object.keys(CAMPOS)) espera(`formato: sem ${campo}`, String(faltas(rel([achado({ [campo]: null })], 'média')).includes(`sem ${campo}`)), 'true');
espera('formato: campo vazio', vale(rel([achado({ Correção: '' })], 'média')), 'false');
espera('formato: saída em bloco de código na linha de baixo', faltas(rel([achado({ Saída: '\n```\nGravidade: alta\n```' })], 'média')), '');
espera('formato: segundo achado incompleto', vale(rel([achado(), achado({ Teste: null }, 2)], 'média')), 'false');
espera('formato: última linha menor que o pior achado', vale(rel([achado({ Gravidade: 'alta' })], 'baixa')), 'false');
espera('formato: sem a última linha', vale(achado()), 'false');
espera('formato: gravidade com comentário', vale(rel([achado({ Gravidade: 'baixa' })], 'baixa, moderada')), 'false');
espera('formato: gravidade sem achado', vale('um problema\n\nGravidade: baixa'), 'false');
espera('formato: duas últimas linhas diferentes', vale('Gravidade: alta\n\nGravidade: nenhuma'), 'false');
espera('leve: baixa', String(ehLeve(rel([achado({ Gravidade: 'baixa' })], 'baixa'))), 'true');
espera('leve: média', String(ehLeve(rel([achado()], 'média'))), 'false');
espera('fechada: achado completo', String(temCorrecaoFechada(`Papel: correcao\n${achado()}`)), 'true');
espera('fechada: correção em aberto', String(temCorrecaoFechada(achado({ Correção: 'em aberto' }))), 'false');
espera('fechada: teste nenhum', String(temCorrecaoFechada(achado({ Teste: 'nenhum, é texto' }))), 'false');
espera('fechada: um dos dois em aberto', String(temCorrecaoFechada(achado() + achado({ Correção: '**em aberto**' }, 2))), 'false');
const ABERTO = { Correção: 'em aberto', Gravidade: 'alta' };
const CERCA = { Saída: '```\n1\n```' };
espera('cerca na linha do campo: lê os dois achados', String(leRelatorio(achado(CERCA) + achado(CERCA, 2)).achados.length), '2');
espera('cerca na linha do campo: relatório certo passa', faltas(rel([achado(CERCA), achado({ ...CERCA, Gravidade: 'alta' }, 2)], 'alta')), '');
espera('cerca na linha do campo: achado alto não fica leve', String(ehLeve(rel([achado({ ...CERCA, Gravidade: 'baixa' }), achado({ ...CERCA, ...ABERTO }, 2)], 'baixa'))), 'false');
espera('cerca na linha do campo: segundo em aberto', String(temCorrecaoFechada(achado(CERCA) + achado({ ...CERCA, ...ABERTO }, 2))), 'false');
espera('cerca com quatro crases guarda a de três', faltas(rel([achado({ Saída: '````\n```\nGravidade: alta\n````' })], 'média')), '');
espera('código de três crases numa linha só não abre cerca', faltas(rel([achado({ Saída: '```1``` e não 2' })], 'média')), '');
espera('cerca sem fechamento: relatório recusado', vale(rel([achado({ Gravidade: 'baixa' })], 'baixa') + '```\n### Achado 2: y\n- Gravidade: alta'), 'false');
espera('cerca sem fechamento: correção aberta', String(temCorrecaoFechada(`${achado()}\n\`\`\`\n### Achado 2: y`)), 'false');
for (const titulo of ['**Achado 2: y**', '### 2. y', '### Defeito 2', '- Achado 2: y']) {
	const outro = (campos) => achado(campos, 2).replace(/^### .*/, titulo);
	espera(`título ${titulo}: relatório incompleto recusado`, vale(rel([achado(), outro({ Comando: null })], 'média')), 'false');
	espera(`título ${titulo}: correção sem dono é aberta`, String(temCorrecaoFechada(achado() + outro())), 'false');
}
for (const valor of ['(em aberto)', '"em aberto"', 'em  aberto', 'fica em aberto: X ou Y', 'nenhuma', 'não há', 'aberta', 'a definir', 'a decidir', 'pendente', 'TBD', 'não sei', 'sem proposta para `f`', 'depende: `x` ou `y`', 'em **aberto**', 'refatore o módulo', 'N/A', '?', '-']) espera(`fechada: Correção ${valor}`, String(temCorrecaoFechada(achado({ Correção: valor }))), 'false');
for (const valor of ['(nenhum)', 'nenhuma', 'não há', 'n/a', 'sem teste', 'não se aplica', 'inexistente', 'os casos acima', '—']) espera(`fechada: Teste ${valor}`, String(temCorrecaoFechada(achado({ Teste: valor }))), 'false');
for (const trecho of ['> ### Achado 2: y\n> - Correção: em aberto', '```\n### Achado 2: y\n- Correção: em aberto\n```', 'O achado 2 segue em aberto.']) espera(`fechada: em aberto fora do achado ${trecho.slice(0, 8)}`, String(temCorrecaoFechada(`${achado()}\n${trecho}`)), 'false');
espera('fechada: correção em bloco de código', String(temCorrecaoFechada(achado({ Correção: 'troque por\n```js\nsoma(a, b)\n```' }))), 'true');
espera('fechada: correção toda entre crases', String(temCorrecaoFechada(achado({ Correção: '`return a + b`', Teste: '`npm test`' }))), 'true');
for (const valor of ['apague a linha 3 de soma.js', 'refaça a fila, p.ex. com trava', 'reescreva em Node.js']) espera(`fechada: sem crases ${valor}`, String(temCorrecaoFechada(achado({ Correção: valor }))), 'false');
espera('formato: gravidade do achado com comentário diz o motivo', faltas(rel([achado({ Gravidade: 'média (uso normal)' })], 'média')), '"Achado 1: soma errada" sem Gravidade igual a alta, média ou baixa, sem comentário');
const LEVE = achado({ Gravidade: 'baixa' });
const soUmaFalta = (nome, texto, trecho) => espera(`formato: só ${nome}`, String(faltas(texto).split('; ').length === 1 && faltas(texto).includes(trecho)), 'true');
soUmaFalta('bloco sem fechamento', `${LEVE}\nGravidade: baixa\n\`\`\`\nx`, 'sem fechamento');
soUmaFalta('achado dentro de bloco', rel([achado({ Saída: '\n```\n### Achado 2: y\n```' })], 'média'), 'dentro de um bloco');
soUmaFalta('correção dentro de bloco', rel([achado({ Saída: '\n```\n- Correção: x\n```' })], 'média'), 'dentro de um bloco');
soUmaFalta('Local solto', `${LEVE}\n## Fim\n- Local: b.js:1\n\nGravidade: baixa`, 'há Local: fora');
soUmaFalta('Saída solta', `${LEVE}\n## Fim\n- Saída: trava\n\nGravidade: baixa`, 'há Saída: fora');
soUmaFalta('Correção solta', `${LEVE}\n## Fim\n- Correção: x\n\nGravidade: baixa`, 'há Correção: fora');
soUmaFalta('marca de til na frase', rel([achado({ Saída: 'o README abre ~~~ e segue' })], 'média'), 'no meio de uma frase');
soUmaFalta('linguagem separada da marca', rel([achado({ Saída: '\n```1``` e ``` js' })], 'média'), 'nome da linguagem');
espera('formato: título do mesmo nível fecha o achado', faltas(`${achado()}### Conferido\nComando: node x.js\n\nGravidade: média`), '');
espera('formato: texto depois da Gravidade do achado', faltas(`${achado()}Vale conferir no Linux.\n\n## Fim\nGravidade: média`), '');
soUmaFalta('a gravidade nenhuma no achado', rel([achado({ Gravidade: 'nenhuma' })], 'baixa'), 'Gravidade igual a');
espera('formato: gravidade citada entre crases não conta', faltas(rel([achado({ Saída: 'o título `Gravidade: alta` passa' })], 'média')), '');
soUmaFalta('última linha menor que a pior', rel([achado({ Gravidade: 'alta' })], 'baixa'), 'não é a pior gravidade');
soUmaFalta('gravidade sem achado', 'um problema\n\nGravidade: baixa', 'nenhum achado está sob um título');
espera('formato: subtítulo menor não fecha o achado', faltas(rel([achado().replace('- **Teste', '#### Detalhe\n- **Teste')], 'média')), '');
espera('formato: Comando fora de achado é livre', faltas(rel([achado()], 'média').replace('nada', 'Comando: node x.js')), '');
for (const valor of ['a definir: `x`', 'pendente: `x`', 'n/a `x`', 'nada em `x`', 'aberta: `x`', 'não `x`']) espera(`fechada: ausência com citação ${valor}`, String(temCorrecaoFechada(achado({ Correção: valor }))), 'false');
espera('fechada: Teste repetido', String(temCorrecaoFechada(achado({ Teste: 't.js\n- Teste: nenhum' }))), 'false');
espera('fechada: achado sem um campo', String(temCorrecaoFechada(achado({ Local: null }))), 'false');
espera('fechada: duas gravidades soltas', String(temCorrecaoFechada(`${achado()}\n## Fim\nGravidade: média\nGravidade: média`)), 'false');
const MENCAO = { Saída: 'o README abre ```js e nunca fecha', Teste: 'nenhum' };
espera('menção a cerca na frase: lê os dois achados', String(leRelatorio(achado(MENCAO) + achado({ Saída: '\n```js\n1\n```' }, 2)).achados.length), '2');
espera('menção a cerca na frase: recusa e diz o motivo', String(faltas(rel([achado(MENCAO)], 'média')).includes('no meio de uma frase')), 'true');
espera('menção a cerca na frase: correção aberta', String(temCorrecaoFechada(achado(MENCAO) + achado({ Saída: '\n```js\n1\n```' }, 2))), 'false');
espera('cerca aberta depois de texto não esconde achado', String(leRelatorio(achado({ Saída: 'imprimiu ```\n1\n```' }) + achado({ Saída: 'imprimiu ```\n1\n```' }, 2)).problemas.length > 0), 'true');
espera('cerca em citação fecha', faltas(rel([achado({ Saída: '\n> ```\n> 1\n> ```' })], 'média')), '');
espera('cerca dentro de cerca não esconde achado', vale(rel([achado({ Saída: '\n```\nx\n```\ny\n```', Gravidade: 'baixa' }), achado({ Saída: '\n```\n1\n```', Gravidade: 'baixa' }, 2)], 'baixa')), 'false');
espera('formato: achado em negrito sem correção', vale(`${achado({ Gravidade: 'baixa' })}**Achado 2: perde dados**\n- Local: b.js:9\n- Comando: node p.js\n- Saída: trava\n\nGravidade: baixa`), 'false');
espera('formato: achado sob outro título sem correção', vale(`${achado({ Gravidade: 'baixa' })}### Defeito 2\n- Local: b.js:9\n- Saída: trava\n\nGravidade: baixa`), 'false');
espera('formato: Correção: solta', vale(`${achado()}\n## Fim\n- Correção: x\n\nGravidade: média`), 'false');
espera('formato: nenhuma e depois alta', vale('Gravidade: nenhuma\n\nGravidade: alta'), 'false');
espera('formato: achado com gravidade nenhuma', vale(rel([achado({ Gravidade: 'nenhuma' })], 'nenhuma')), 'false');
espera('fechada: sem achado', String(temCorrecaoFechada('Papel: correcao\nObjetivo: y')), 'false');

const T = (min) => Date.parse('2026-03-01T10:00:00Z') + min * 60e3;
const agente = (min, papel, leve, fim = min + 0.5) => evento.revisao(T(min), { id: `${min}`, agente: 'general-purpose', prompt: `Papel: ${papel}\nx`, model: 'opus', concluido: T(fim), leve });
for (const [nome, eventos, esperado] of [
	['painel grave sem correção antes', [agente(1, 'revisao', false)], false],
	['revisão da correção grave', [agente(1, 'correcao'), agente(2, 'revisao', false)], true],
	['revisão da correção leve', [agente(1, 'correcao'), agente(2, 'revisao', true)], false],
	['um assento grave e outro leve', [agente(1, 'correcao'), agente(2, 'revisao', false), agente(2.1, 'revisao', true)], true],
	['correção nova ainda sem revisão mantém o veredito', [agente(1, 'correcao'), agente(2, 'revisao', false), agente(3, 'correcao')], true],
	['segunda correção aprovada', [agente(1, 'correcao'), agente(2, 'revisao', false), agente(3, 'correcao'), agente(4, 'revisao', true)], false],
	['revisão lançada antes do fim da correção não julga', [agente(1, 'correcao', undefined, 3), agente(2, 'revisao', false, 4)], false],
	['push não recomeça', [agente(1, 'correcao'), agente(2, 'revisao', false), evento.publicacao(T(3), 'git push origin x')], true],
	['merge não recomeça', [agente(1, 'correcao'), agente(2, 'revisao', false), evento.publicacao(T(3), 'git merge master')], true],
	['PR não recomeça', [agente(1, 'correcao'), agente(2, 'revisao', false), evento.publicacao(T(3), 'gh pr create --fill')], true],
	['revisão grave lançada com outra correção em curso', [agente(1, 'correcao', undefined, 2), agente(3, 'correcao', undefined, 6), agente(4, 'revisao', false, 5)], true],
	['revisão grave que conclui depois de outra correção mantém o veredito', [agente(1, 'correcao'), agente(2, 'revisao', false, 5), agente(3, 'correcao', undefined, 4)], true],
	['correção e revisão leve no mesmo instante quitam a grave', [agente(1, 'correcao', undefined, 2), agente(2, 'revisao', false, 3), agente(3, 'correcao', undefined, 4), agente(4, 'revisao', true, 5)], false],
	['sicko não julga', [agente(1, 'correcao'), { ...agente(2, 'revisao', false), agente: 'alicerce:comment-sicko' }], false],
	['publicação recomeça', [agente(1, 'correcao'), agente(2, 'revisao', false), evento.publicacao(T(3), 'git commit')], false],
]) espera(`reprovada: ${nome}`, String(correcaoReprovada(eventos)), String(esperado));

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-relatorio-'));
fs.mkdirSync(path.join(base, '.git'));
const principal = path.join(base, 's.jsonl');
const pasta = path.join(base, 's', 'subagents');
fs.mkdirSync(pasta, { recursive: true });
let relogio = Date.parse('2026-03-01T10:00:00Z');
const ts = () => new Date((relogio += 1000)).toISOString();
const doUsuario = (content) => ({ type: 'user', timestamp: ts(), message: { role: 'user', content } });
const doAgente = (content) => ({ type: 'assistant', timestamp: ts(), message: { role: 'assistant', model: 'claude-opus-5-5', content } });
const grava = (arquivo, linhas) => fs.writeFileSync(arquivo, linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
const roda = (hook, entrada) => JSON.parse(spawnSync('node', [path.join(HOOKS, hook)], { input: JSON.stringify(entrada), encoding: 'utf8' }).stdout || '{}');
const PROMPT = 'Papel: revisao\nObjetivo: y';
const sub = path.join(pasta, 'agent-a1.jsonl');
const entrega = (message, linhas = [doUsuario(PROMPT)], extra = {}) => {
	grava(sub, linhas);
	return roda('relatorio.js', { hook_event_name: 'PreToolUse', tool_name: 'SubagentHandback', tool_input: { message }, transcript_path: principal, agent_id: 'a1', agent_type: 'general-purpose', ...extra });
};
const para = (texto, linhas = [doUsuario(PROMPT)], extra = {}) => {
	grava(sub, linhas);
	return roda('relatorio.js', { hook_event_name: 'SubagentStop', last_assistant_message: texto, transcript_path: principal, agent_transcript_path: sub, agent_id: 'a1', agent_type: 'general-purpose', ...extra });
};
const veredito = (o) => o.hookSpecificOutput?.permissionDecision || o.decision || (o.systemMessage ? 'avisa' : 'passa');
const recusa = entrega('achei um bug').hookSpecificOutput?.permissionDecisionReason || '';
espera('entrega: fora do formato é negada', veredito(entrega('achei um bug')), 'deny');
espera('entrega: no formato passa', veredito(entrega(rel([achado()], 'média'))), 'passa');
espera('entrega: outro papel passa', veredito(entrega('pronto', [doUsuario('Papel: correcao\nx')])), 'passa');
espera('entrega: prompt em blocos', veredito(entrega('achei um bug', [doUsuario([{ type: 'text', text: PROMPT }])])), 'deny');
espera('entrega: sicko passa', veredito(entrega('matei 3', undefined, { agent_type: 'alicerce:comment-sicko' })), 'passa');
const negada = doAgente([{ type: 'tool_use', id: 't', name: 'SubagentHandback', input: { message: 'achei um bug' } }]);
const negado = doUsuario([{ type: 'tool_result', tool_use_id: 't', is_error: true, content: `PreToolUse:SubagentHandback hook error: ${recusa}` }]);
espera('entrega: segunda recusa', veredito(entrega('achei um bug', [doUsuario(PROMPT), negada, negado])), 'deny');
espera('entrega: depois de duas recusas passa com aviso', veredito(entrega('achei um bug', [doUsuario(PROMPT), negada, negado, negado])), 'avisa');
const leitura = doUsuario([{ type: 'tool_result', tool_use_id: 'r', content: fs.readFileSync(path.join(HOOKS, 'relatorio.js'), 'utf8') }]);
const semEfeito = doUsuario([{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: '{"success":false,"message":"Nothing was sent"}' }] }]);
espera('entrega: ler o próprio hook não gasta recusa', veredito(entrega('achei um bug', [doUsuario(PROMPT), leitura, leitura])), 'deny');
const entregue = doUsuario([{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: '{"success":true}' }] }]);
espera('entrega: resposta do revisor retomado passa', veredito(entrega('Vale também no Linux.', [doUsuario(PROMPT), negada, entregue, doUsuario('E no Linux?')])), 'passa');
espera('entrega: a chamada em curso não conta como entregue', veredito(entrega('achei um bug', [doUsuario(PROMPT), negada])), 'deny');
espera('entrega: prompt que cita a marca não gasta recusa', veredito(entrega('achei um bug', [doUsuario(`${PROMPT}\n${recusa}`), negada, negado])), 'deny');
espera('parada: sem last_assistant_message lê o transcript', veredito(para(undefined, [doUsuario(PROMPT), doAgente([{ type: 'text', text: 'achei um bug' }])])), 'block');
espera('entrega: agente principal passa', veredito(entrega('achei um bug', undefined, { agent_id: undefined })), 'passa');
const outroErro = doUsuario([{ type: 'tool_result', tool_use_id: 't', is_error: true, content: 'PreToolUse:SubagentHandback hook error: outro hook' }]);
espera('entrega: recusa de outro hook não conta', veredito(entrega('achei um bug', [doUsuario(PROMPT), negada, outroErro, outroErro])), 'deny');
espera('entrega: fork do revisor passa', veredito(entrega('achei um bug', undefined, { agent_type: 'fork' })), 'passa');
espera('parada: entrega negada não conta como entregue', veredito(para('achei um bug', [doUsuario(PROMPT), negada, negado])), 'block');
espera('parada: entrega sem efeito não conta como entregue', veredito(para('achei um bug', [doUsuario(PROMPT), negada, semEfeito])), 'block');
espera('parada: outra ferramenta não é entrega', veredito(para('achei um bug', [doUsuario(PROMPT), doAgente([{ type: 'tool_use', id: 'b', name: 'Bash', input: {} }])])), 'block');
const emTexto = (text) => doAgente([{ type: 'text', text }]);
espera('relatório: texto do usuário e texto vazio não contam', relatorioDe([emTexto('Gravidade: baixa'), emTexto(' '), doUsuario([{ type: 'text', text: 'E no Linux?' }])]), 'Gravidade: baixa');
espera('parada: sem agent_transcript_path', veredito(para('achei um bug', undefined, { agent_transcript_path: undefined })), 'block');
espera('parada: fora do formato bloqueia', veredito(para('achei um bug')), 'block');
espera('parada: no formato passa', veredito(para('Gravidade: nenhuma')), 'passa');
espera('parada: relatório já entregue não bloqueia', veredito(para('', [doUsuario(PROMPT), doAgente([{ type: 'tool_use', id: 'h', name: 'SubagentHandback', input: { message: 'x' } }])])), 'passa');
espera('parada: depois de duas recusas passa com aviso', veredito(para('achei um bug', [doUsuario(PROMPT), doUsuario(`Stop hook feedback:\n${recusa}`), doUsuario(`Stop hook feedback:\n${recusa}`)])), 'avisa');
espera('entrada ilegível avisa', veredito(roda('relatorio.js', null)), 'avisa');

const chama = (prompt, extra = {}, transcript = principal) => roda('guard.js', { tool_name: 'Agent', cwd: base, transcript_path: transcript, tool_input: { description: 'd', subagent_type: 'general-purpose', prompt, ...extra } });
const rota = (o) => `${o.hookSpecificOutput?.updatedInput?.model}/${o.hookSpecificOutput?.updatedInput?.effort}`;
const FECHADA = `Papel: correcao\nObjetivo: y\n\n${achado()}`;
grava(principal, [doUsuario('oi')]);
for (const model of ['opus', 'fable', 'sonnet', undefined]) espera(`rota: correção fechada pedida em ${model}`, rota(chama(FECHADA, { model })), 'sonnet/medium');
espera('rota: correção em aberto', rota(chama(`Papel: correcao\n${achado({ Correção: 'em aberto' })}`, { model: 'sonnet' })), 'opus/high');
espera('rota: brief sem achado', rota(chama('Papel: correcao\nconserte', { model: 'sonnet' })), 'opus/high');
espera('rota: aviso diz o motivo', chama(FECHADA, { model: 'opus', effort: 'high' }).systemMessage, 'alicerce: papel correcao -> sonnet/medium (model reescrito de opus) (reescrito de high) (correção fechada)');
espera('rota: aviso de correção sem citação', String(chama(FECHADA.replaceAll('`', ''), { model: 'opus' }).systemMessage.includes('sem código entre crases')), 'true');
espera('rota: repetir a chamada reescrita dá o mesmo', rota(chama(FECHADA, { model: 'sonnet', effort: 'medium' })), 'sonnet/medium');
espera('rota: transcript ilegível vai para opus', rota(chama(FECHADA, {}, path.join(base, 'nao-existe.jsonl'))), 'opus/high');

const lancada = (id, prompt, model) => [doAgente([{ type: 'tool_use', id, name: 'Agent', input: { subagent_type: 'general-purpose', prompt, model } }]), doUsuario([{ type: 'tool_result', tool_use_id: id, content: 'ok' }])];
const comRevisao = (gravidade) => {
	const correcao = lancada('c1', FECHADA, 'sonnet');
	const relatorio = doAgente([{ type: 'text', text: rel([achado({ Gravidade: gravidade })], gravidade) }]);
	grava(principal, [doUsuario('oi'), ...correcao, ...lancada('r1', PROMPT, 'opus')]);
	grava(sub, [doUsuario(PROMPT), relatorio]);
	fs.writeFileSync(path.join(pasta, 'agent-a1.meta.json'), JSON.stringify({ toolUseId: 'r1' }));
};
comRevisao('média');
espera('rota: a revisão reprovou a correção em sonnet', rota(chama(FECHADA, { model: 'sonnet' })), 'opus/high');
comRevisao('baixa');
espera('rota: a revisão aprovou a correção em sonnet', rota(chama(FECHADA, { model: 'opus' })), 'sonnet/medium');

fs.rmSync(base, { recursive: true, force: true });
console.log(falhas ? `${falhas} FALHA(S)` : 'TODOS OK');
process.exit(falhas ? 1 : 0);
