const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const SCRIPT = path.join(RAIZ, 'scripts', 'fechamento.js');
const HOOK = path.join(RAIZ, 'hooks', 'fechamento.js');
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-fechamento-')));
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
const repo = path.join(tmp, 'repo');
fs.mkdirSync(repo);
git(repo, 'init', '-q');
git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x');
const wt = path.join(tmp, 'wt');
git(repo, 'worktree', 'add', '-q', wt);
const ARQUIVO = path.join(repo, '.audit', 'fechamento.jsonl');
const registros = (arquivo = ARQUIVO) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const grava = (cwd, ...args) => spawnSync('node', [SCRIPT, ...args], { cwd, encoding: 'utf8' });

let r = grava(wt, 's0', 'principal', 'nao-fez', 'nenhum', 'nada ficou de fora');
espera('script: grava e sai com 0', String(r.status), '0');
espera('script: na worktree, grava no checkout principal', `${fs.existsSync(ARQUIVO)} ${fs.existsSync(path.join(wt, '.audit'))}`, 'true false');
const [primeiro] = registros();
espera('script: uma linha com os seis campos', JSON.stringify(Object.keys(primeiro || {})), JSON.stringify(['ts', 'sessao', 'agente', 'categoria', 'item', 'motivo']));
espera('script: valores da linha', JSON.stringify([primeiro?.sessao, primeiro?.agente, primeiro?.categoria, primeiro?.item, primeiro?.motivo]), JSON.stringify(['s0', 'principal', 'nao-fez', 'nenhum', 'nada ficou de fora']));
espera('script: ts em ISO', String(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(primeiro?.ts)), 'true');
r = grava(wt, 's0', 'principal', 'esqueceu', 'x', 'y');
espera('script: categoria desconhecida sai com 1', `${r.status} ${registros().length}`, '1 1');
r = grava(wt, 's0', 'principal', 'pulou', 'x');
espera('script: sem o motivo sai com 1', `${r.status} ${registros().length}`, '1 1');
r = grava(repo, 's0', 'principal', 'deduziu', 'linha com\nquebra', 'motivo');
espera('script: no checkout principal, mesmo arquivo, uma linha por item', `${r.status} ${registros().length} ${registros()[1]?.item}`, '0 2 linha com\nquebra');
const fora = path.join(tmp, 'fora');
fs.mkdirSync(fora);
r = grava(fora, 's0', 'principal', 'pulou', 'nenhum', 'nada');
espera('script: fora de git, grava no cwd', `${r.status} ${registros(path.join(fora, '.audit', 'fechamento.jsonl')).length}`, '0 1');

const tr = path.join(tmp, 'sessao.jsonl');
const trSub = path.join(tmp, 'agente-a1.jsonl');
fs.writeFileSync(tr, '');
fs.writeFileSync(trSub, '');
const entrada = (tipo, conteudo) => `${JSON.stringify({ type: tipo, timestamp: new Date().toISOString(), message: { role: tipo, content: conteudo } })}\n`;
const usa = (nome, arquivo = tr) => fs.appendFileSync(arquivo, entrada('assistant', [{ type: 'tool_use', id: 't', name: nome, input: {} }]));
const parouCom = (motivo, arquivo = tr) => fs.appendFileSync(arquivo, entrada('user', `Stop hook feedback:
${motivo}`));
const fala = (arquivo = tr) => fs.appendFileSync(arquivo, entrada('user', 'pergunta') + entrada('assistant', [{ type: 'text', text: 'resposta' }]));
const fechaUmPorVez = (sessao, agente, categorias, arquivo = tr) => {
	for (const c of categorias) {
		usa('Bash', arquivo);
		grava(wt, sessao, agente, c, 'item', 'motivo');
	}
};
const fechaNumComando = (sessao, agente, arquivo = tr) => {
	usa('Bash', arquivo);
	for (const c of ['nao-fez', 'deduziu', 'pulou']) grava(wt, sessao, agente, c, 'nenhum', 'nada');
};
function para(extra = {}) {
	const s = spawnSync('node', [HOOK], { input: JSON.stringify({ session_id: 's1', cwd: wt, transcript_path: tr, hook_event_name: 'Stop', stop_hook_active: false, ...extra }), encoding: 'utf8' });
	let o = {};
	try {
		o = s.stdout.trim() ? JSON.parse(s.stdout) : {};
	} catch {
		o = { erro: s.stdout };
	}
	const resultado = s.status !== 0 ? `exit ${s.status}` : o.decision === 'block' ? 'bloqueia' : o.systemMessage ? 'avisa' : o.erro ? 'saída ilegível' : 'passa';
	return { resultado, o };
}
const desta = (sessao, agente) => registros().filter((x) => x.sessao === sessao && x.agente === agente);

fala();
espera('stop: turno só de texto, sem fechamento', para().resultado, 'passa');
usa('Read');
usa('Grep');
usa('Agent');
espera('stop: ferramentas que não mudam estado', para().resultado, 'passa');
usa('Edit');
const pedido = para();
espera('stop: Edit sem fechamento bloqueia', pedido.resultado, 'bloqueia');
const motivo = pedido.o.reason || '';
espera('stop: motivo traz o comando com a sessão e o agente', String(motivo.includes(`${SCRIPT.replace(/\\/g, '/')}" s1 principal`)), 'true');
espera('stop: motivo pede as três categorias, o nenhum e a tabela', String(['nao-fez', 'deduziu', 'pulou', 'nenhum', '| Fechamento | Item | Motivo |', 'log de decisões'].every((t) => motivo.includes(t))), 'true');
fechaUmPorVez('s1', 'principal', ['nao-fez', 'deduziu', 'pulou']);
espera('stop: fechamento em três chamadas, depois do Edit, passa', para().resultado, 'passa');
fala();
espera('stop: turno só de texto depois do fechamento passa', para().resultado, 'passa');
usa('Bash');
espera('stop: Bash depois do último item bloqueia', para().resultado, 'bloqueia');
fechaNumComando('s1', 'principal');
espera('stop: fechamento num comando só passa', para().resultado, 'passa');
for (const ferramenta of ['Write', 'NotebookEdit', 'PowerShell']) {
	usa(ferramenta);
	espera(`stop: ${ferramenta} depois do fechamento bloqueia`, para().resultado, 'bloqueia');
	fechaNumComando('s1', 'principal');
}
usa('Edit');
fechaUmPorVez('s1', 'principal', ['nao-fez']);
const parcial = para();
espera('stop: fechamento sem deduziu e pulou bloqueia', parcial.resultado, 'bloqueia');
parouCom(parcial.o.reason);
const antes = desta('s1', 'principal').length;
const segunda = para({ stop_hook_active: true });
espera('stop: segunda parada não bloqueia e avisa', segunda.resultado, 'avisa');
const gravados = desta('s1', 'principal').slice(antes);
espera('stop: segunda parada grava não declarado nas que faltam', JSON.stringify(gravados.map((x) => [x.categoria, x.item])), JSON.stringify([['deduziu', 'não declarado'], ['pulou', 'não declarado']]));
espera('stop: o aviso cita o arquivo', String((segunda.o.systemMessage || '').includes(ARQUIVO)), 'true');
espera('stop: depois do não declarado, a parada passa', para().resultado, 'passa');
fala();
espera('stop: e o turno só de texto seguinte passa', para().resultado, 'passa');
espera('stop: segunda parada com o fechamento feito passa sem gravar', `${para({ stop_hook_active: true }).resultado} ${desta('s1', 'principal').length - antes}`, 'passa 2');
usa('Edit');
parouCom(motivo);
espera('stop: segunda parada sem nada gravado não bloqueia', para({ stop_hook_active: true }).resultado, 'avisa');
espera('stop: e grava não declarado nas três', JSON.stringify(desta('s1', 'principal').slice(-3).map((x) => [x.categoria, x.item])), JSON.stringify(['nao-fez', 'deduziu', 'pulou'].map((c) => [c, 'não declarado'])));
espera('stop: e a parada seguinte passa', para().resultado, 'passa');
const DO_STOP = 'Esta sessão trabalhou em mais de uma fase e ainda não tem nota de retomada. Crie a nota antes de parar.';
usa('Edit');
fechaNumComando('s1', 'principal');
espera('stop: fechamento gravado antes do bloqueio do stop.js passa', para().resultado, 'passa');
parouCom(DO_STOP);
usa('Write');
const antesDoStop = desta('s1', 'principal').length;
const depoisDoStop = para({ stop_hook_active: true });
espera('stop: segunda parada depois do bloqueio do stop.js bloqueia', depoisDoStop.resultado, 'bloqueia');
espera('stop: e não grava não declarado', String(desta('s1', 'principal').length - antesDoStop), '0');
fechaNumComando('s1', 'principal');
espera('stop: o agente que atende o fechamento passa', para({ stop_hook_active: true }).resultado, 'passa');
espera('stop: sem não declarado na trilha', String(desta('s1', 'principal').slice(antesDoStop).some((x) => x.item === 'não declarado')), 'false');
usa('Edit');
parouCom(DO_STOP);
espera('stop: depois do stop.js, o fechamento bloqueia uma vez', para({ stop_hook_active: true }).resultado, 'bloqueia');
parouCom(depoisDoStop.o.reason);
espera('stop: a parada depois do próprio bloqueio não bloqueia', para({ stop_hook_active: true }).resultado, 'avisa');
usa('Edit');
parouCom(motivo);
parouCom(DO_STOP);
const antesDosDois = desta('s1', 'principal').length;
espera('stop: o próprio bloqueio antes do feedback do stop.js não bloqueia de novo', para({ stop_hook_active: true }).resultado, 'avisa');
espera('stop: com os dois feedbacks, grava não declarado nas três', JSON.stringify(desta('s1', 'principal').slice(antesDosDois).map((x) => [x.categoria, x.item])), JSON.stringify(['nao-fez', 'deduziu', 'pulou'].map((c) => [c, 'não declarado'])));
usa('Edit');
fechaNumComando('s2', 'principal');
espera('stop: fechamento de outra sessão não vale', para().resultado, 'bloqueia');
fechaNumComando('s1', 'a1');
espera('stop: fechamento de outro agente não vale', para().resultado, 'bloqueia');
fechaNumComando('s1', 'principal');
espera('stop: fechamento desta sessão e deste agente vale', para().resultado, 'passa');

const sub = (extra = {}) => para({ hook_event_name: 'SubagentStop', agent_id: 'a1', agent_transcript_path: trSub, ...extra });
fala(trSub);
espera('subagente: só texto passa', sub().resultado, 'passa');
usa('Edit', trSub);
fechaNumComando('s1', 'principal');
const pedidoSub = sub();
espera('subagente: Edit sem fechamento do subagente bloqueia', pedidoSub.resultado, 'bloqueia');
espera('subagente: motivo traz o id do agente', String((pedidoSub.o.reason || '').includes(`fechamento.js" s1 a1 `)), 'true');
fechaUmPorVez('s1', 'a1', ['nao-fez', 'deduziu', 'pulou'], trSub);
espera('subagente: com o fechamento, passa', sub().resultado, 'passa');
usa('Bash', trSub);
espera('subagente: stop_hook_active sem o próprio bloqueio no transcript bloqueia', sub({ stop_hook_active: true }).resultado, 'bloqueia');
parouCom(pedidoSub.o.reason, trSub);
espera('subagente: segunda parada não bloqueia', sub({ stop_hook_active: true }).resultado, 'avisa');
espera('subagente: grava não declarado com o id do agente', String(desta('s1', 'a1').filter((x) => x.item === 'não declarado').length), '3');
espera('subagente: o fechamento do principal não muda', para().resultado, 'passa');
const pastaSub = path.join(tmp, 'sessao', 'subagents');
fs.mkdirSync(pastaSub, { recursive: true });
usa('Write', path.join(pastaSub, 'agent-a2.jsonl'));
espera('subagente: sem agent_transcript_path, acha o transcript pelo id', para({ hook_event_name: 'SubagentStop', agent_id: 'a2' }).resultado, 'bloqueia');

const ilegivel = spawnSync('node', [HOOK], { input: 'não é json', encoding: 'utf8' });
espera('stop: entrada ilegível sai com 0, avisa e não bloqueia', `${ilegivel.status} ${/fechamento/.test(ilegivel.stdout)} ${ilegivel.stdout.includes('"block"')}`, '0 true false');
espera('stop: transcript ausente passa', para({ transcript_path: path.join(tmp, 'nao-existe.jsonl') }).resultado, 'passa');

const REGRAS = path.join(RAIZ, 'hooks', 'regras.js');
const regra = (parte, evento) => spawnSync('node', [REGRAS, parte], { input: JSON.stringify({ hook_event_name: evento, session_id: 's9', agent_id: evento === 'SubagentStart' ? 'a9' : undefined }), encoding: 'utf8' }).stdout;
const naSessao = regra('sessao-3', 'SessionStart');
espera('regras: a sessão recebe o comando com a sessão e principal', String(naSessao.includes(`${RAIZ.replace(/\\/g, '/')}/scripts/fechamento.js" s9 principal`)), 'true');
let noSubagente = '';
try {
	noSubagente = JSON.parse(regra('subagente-3', 'SubagentStart')).hookSpecificOutput.additionalContext;
} catch {
	noSubagente = '';
}
espera('regras: o subagente recebe o comando com o id dele', String(noSubagente.includes('scripts/fechamento.js" s9 a9')), 'true');
espera('regras: pede o fechamento por último, depois do log de decisões', String(/por último, depois do log de decisões/.test(naSessao)), 'true');

git(repo, 'worktree', 'remove', '--force', wt);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
