// Portão de revisão: a função pura direto, e o hook por processo.
// Uso: node tests/portao.test.js

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTAO = path.join(__dirname, '..', 'hooks', 'portao.js');
const { analisa, linhaDoTempo, decide } = require(PORTAO);
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

// O que o comando faz.
const resumo = (a) => [a.publica && 'publica', a.commit && 'commit', a.todos && 'todos', a.nomeiaCodigo && 'código', a.pasta && `pasta=${a.pasta}`, ...a.mensagens.map((m) => `msg=${m}`)].filter(Boolean).join(' ') || 'nada';
for (const [comando, esperado] of [
	['git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['git -C pasta commit -m "feat: x"', 'publica commit pasta=pasta msg=feat: x'],
	['git add . && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add -A; git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add -u && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add decisions.tsv .audit/t.tsv && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add src/a.js && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git commit -m "feat: x" -- src/a.js', 'publica commit código msg=feat: x'],
	['git commit -qa -m "chore: trilha"', 'publica commit todos msg=chore: trilha'],
	['git commit -am "feat: y"', 'publica commit todos msg=feat: y'],
	['git commit --all --message="feat: z"', 'publica commit todos msg=feat: z'],
	['git commit -m "\nfeat: linha em branco antes\n\ncorpo"', 'publica commit msg=feat: linha em branco antes'],
	['git commit -F msg.txt', 'publica commit'],
	['git commit', 'publica commit'],
	["git commit -m \"$(cat <<'EOF'\nfeat: x\n\nCo-Authored-By: y\nEOF\n)\"", 'publica commit'],
	['git commit -qa -m "chore: trilha`n`ncorpo"; git log --oneline -1', 'publica commit todos'],
	['echo $(date) && git push', 'publica'],
	['git push origin main', 'publica'],
	['git merge feat/x', 'publica'],
	['git cherry-pick abc', 'publica'],
	['git revert abc', 'publica'],
	['git am patch.mbox', 'publica'],
	['gh pr create --fill', 'publica'],
	['gh pr merge 12 --squash', 'publica'],
	['& "C:\\Program Files\\Git\\bin\\git.exe" commit -m "feat: x"', 'publica commit msg=feat: x'],
	['git status', 'nada'],
	['git log -- decisions.tsv', 'nada'],
	['git commit --dry-run -a', 'nada'],
	['git merge --abort', 'nada'],
	['git cherry-pick --continue', 'nada'],
	['git rebase --quit', 'nada'],
	['git push --dry-run', 'nada'],
	['git push -n origin main', 'nada'],
	['gh pr view 12', 'nada'],
	['echo $(git status)', 'nada'],
	// Opção de isenção só conta como opção de verdade, não como valor de outra.
	['git commit -m "--dry-run"', 'publica commit msg=--dry-run'],
	['git commit -m --abort', 'publica commit msg=--abort'],
	['git commit -F --dry-run', 'publica commit'],
	['git commit --mess --dry-run', 'publica commit msg=--dry-run'],
	['git commit -am --dry-run', 'publica commit todos msg=--dry-run'],
	['git merge -m "--abort" feat/x', 'publica'],
	['git cherry-pick -m 1 --continue', 'nada'],
	['git cherry-pick -X --continue abc', 'publica'],
	['git push -o --dry-run origin main', 'publica'],
	['git push --repo -n', 'publica'],
	['git push origin -- --dry-run', 'publica'],
	['git push -nu origin main', 'nada'],
	// Embrulhos: o comando de dentro é o que conta.
	['env git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['env -i -u HOME PATH=/usr/bin git push', 'publica'],
	['env -S "git commit -m \'feat: x\'"', 'publica commit msg=feat: x'],
	['VAR=1 OUTRA=2 git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['command git push', 'publica'],
	['sudo -u root git push', 'publica'],
	['nohup git push origin main &', 'publica'],
	['time git push', 'publica'],
	['echo x | xargs git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['ls | xargs -I {} git add {}; git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['bash -c "git commit -m \'feat: x\'"', 'publica commit msg=feat: x'],
	['sh -c \'git add . && git commit -m "feat: x"\'', 'publica commit código msg=feat: x'],
	['bash -lc "git push"', 'publica'],
	['bash -o pipefail -c "git push"', 'publica'],
	['pwsh -c "git push"', 'publica'],
	['pwsh -NoProfile -ExecutionPolicy Bypass -Command "git push origin main"', 'publica'],
	['powershell -command git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['powershell "git push"', 'publica'],
	[`pwsh -EncodedCommand ${Buffer.from('git push origin main', 'utf16le').toString('base64')}`, 'publica'],
	['cmd /c git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['cmd.exe /d /C "git push"', 'publica'],
	['& git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['C:/Git/bin/git.exe push', 'publica'],
	['cmd /c cmd /c cmd /c cmd /c cmd /c cmd /c git push', 'publica'],
	// O que não deu para desembrulhar: o texto do segmento decide.
	['timeout 10 git push', 'publica'],
	['node -e "require(\'child_process\').execSync(\'git push\')"', 'publica'],
	['find . -name x -exec git commit -m x ;', 'publica'],
	['Start-Process git -ArgumentList "commit","-m","x"', 'publica'],
	// O fallback não dispara no que só lê ou só cita o texto.
	['git log --grep commit', 'nada'],
	['git log --grep "push" --oneline', 'nada'],
	['cd x && git log --grep commit', 'nada'],
	['grep -rn "git commit" docs', 'nada'],
	['Select-String -Path README.md -Pattern "git push"', 'nada'],
	[`node ${path.join(__dirname, '..', 'scripts', 'log.js')} decisions.tsv F1 "git commit -a só depois do painel" w e r`, 'nada'],
	['bash deploy.sh', 'nada'],
	// O número antes de > é o descritor do redirecionamento, não um caminho.
	['git add decisions.tsv && git commit -m "chore: trilha" 2>&1', 'publica commit msg=chore: trilha'],
	['git commit -m "chore: trilha" 2>/dev/null', 'publica commit msg=chore: trilha'],
	['git log --oneline $(git merge-base HEAD main)..HEAD', 'nada'],
	['git push origin $(git branch --show-current)', 'publica'],
	['echo "git commit"', 'nada'],
]) espera(`analisa(${JSON.stringify(comando)})`, resumo(analisa(comando)), esperado);

// A decisão, sobre a linha do tempo já montada.
const T = (min) => Date.parse('2026-03-01T10:00:00Z') + min * 60000;
const mudanca = (min, origem = 'principal') => ({ tipo: 'mudanca', ts: T(min), arquivo: 'src/a.js', origem });
const publicacao = (min) => ({ tipo: 'publicacao', ts: T(min), comando: 'git commit -m "feat: x"' });
const sicko = (min, concluido = true) => ({ tipo: 'revisao-sicko', ts: T(min), id: `s${min}`, lancadoEm: T(min), concluido });
const agente = (min, model, prompt = 'revise o diff', concluido = true) => ({ tipo: 'revisao-agente', ts: T(min), id: `a${min}${model}`, prompt, model, lancadoEm: T(min), concluido });
const COMMIT = analisa('git commit -m "feat: x"');
const PUSH = analisa('git push');
const SEM_FATOS = { indice: [], arvore: [] };
const veredito = (r) => (r.libera ? 'libera' : `nega: ${r.falta.join(', ')}`);
for (const [nome, eventos, acao, fatos, esperado] of [
	['nada mudou, nada a revisar', [], COMMIT, SEM_FATOS, 'libera'],
	['mudança sem revisão', [mudanca(1)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['mudança com revisão completa', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'Opus')], COMMIT, SEM_FATOS, 'libera'],
	['só opus no painel', [mudanca(1), sicko(2), agente(3, 'opus')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['par em prompts diferentes', [mudanca(1), sicko(2), agente(3, 'fable', 'a'), agente(4, 'opus', 'b')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['só fable', [mudanca(1), sicko(2), agente(3, 'fable')], COMMIT, SEM_FATOS, 'nega: painel'],
	['sicko não concluído', [mudanca(1), sicko(2, false), agente(3, 'fable'), agente(4, 'opus')], COMMIT, SEM_FATOS, 'nega: sicko'],
	['par com um lado não concluído', [mudanca(1), sicko(2), agente(3, 'fable', 'revise o diff', false), agente(4, 'opus')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['revisão antes da última publicação não conta', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5), mudanca(6)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['push logo depois do commit aceito', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5)], PUSH, SEM_FATOS, 'libera'],
	['mudança antes da publicação, revisão depois', [mudanca(1), publicacao(2), sicko(3)], PUSH, SEM_FATOS, 'libera'],
	['commit de subagente na janela', [mudanca(1, 'subagente')], PUSH, SEM_FATOS, 'nega: sicko, painel'],
	['índice com código', [], COMMIT, { indice: ['src/a.js'], arvore: [] }, 'nega: sicko, painel'],
	['índice só com logs', [], COMMIT, { indice: ['decisions.tsv', '.audit/t.tsv'], arvore: ['src/a.js'] }, 'libera'],
	['-a com código na árvore', [], analisa('git commit -a -m "chore: x"'), { indice: [], arvore: ['src/a.js'] }, 'nega: sicko, painel'],
	['-a só com log na árvore', [], analisa('git commit -a -m "chore: x"'), { indice: [], arvore: ['decisions.tsv'] }, 'libera'],
	['git add . no mesmo comando', [], analisa('git add . && git commit -m "chore: x"'), SEM_FATOS, 'nega: sicko, painel'],
	['push não olha o índice', [], PUSH, { indice: ['src/a.js'], arvore: [] }, 'libera'],
	['mensagem fora do formato com revisão completa', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus')], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	['mensagem fora do formato sem mudança', [], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	['mensagem e revisão faltando', [mudanca(1)], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: sicko, painel, mensagem'],
]) espera(`decide: ${nome}`, veredito(decide(eventos, acao, fatos)), esperado);
for (const [mensagem, ok] of [
	['fix(hooks): arruma coisa', true],
	['feat: x', true],
	['feat!: quebra a API', true],
	['refactor(guard e portão)!: x', true],
	['revert: "feat: x"', true],
	['arruma coisa', false],
	['Feat: x', false],
	['feat:x', false],
	['feat(): x', false],
	['wip: x', false],
	['feat: ', false],
]) espera(`mensagem ${JSON.stringify(mensagem)}`, String(decide([], { ...COMMIT, mensagens: [mensagem] }, SEM_FATOS).libera), String(ok));

espera('linhaDoTempo: transcript com 300 mil linhas', (() => {
	try {
		return String(linhaDoTempo(new Array(300000).fill({ type: 'user', timestamp: '2026-03-01T10:00:00Z', message: { content: 'oi' } }), [], os.tmpdir()).length);
	} catch (erro) {
		return erro.message;
	}
})(), '0');

// O hook por processo: transcript sintético e repositório temporário.
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-portao-'));
const repo = path.join(base, 'repo');
fs.mkdirSync(repo);
const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
git('init', '-q');
git('config', 'user.email', 't@t');
git('config', 'user.name', 't');
fs.writeFileSync(path.join(repo, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\n');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
git('add', '.');
git('commit', '-q', '-m', 'chore: base');
const tr = path.join(base, 'sessao.jsonl');
const pastaSub = path.join(base, 'sessao', 'subagents');

let relogio = Date.parse('2026-03-01T10:00:00Z');
let ids = 0;
const ts = () => new Date((relogio += 1000)).toISOString();
const usuario = (conteudo) => ({ type: 'user', timestamp: ts(), message: { role: 'user', content: conteudo } });
const uso = (name, input, id = `toolu_${++ids}`) => ({ type: 'assistant', timestamp: ts(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
const resultado = (id, texto, erro) => usuario([{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: texto }], ...(erro ? { is_error: true } : {}) }]);
const aviso = (id, status) => `<task-notification>\n<task-id>x</task-id>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n<summary>Agent "r" ${status}</summary>\n</task-notification>`;
// Com o modelo ocupado, a notificação chega como comando na fila.
const naFila = (id) => ({ type: 'attachment', timestamp: ts(), attachment: { type: 'queued_command', prompt: aviso(id, 'completed'), commandMode: 'task-notification' } });
// Uma chamada Agent e o resultado dela. `fim`: 'sincrono', 'async', 'notificado', 'fila', 'falhou' ou 'erro'.
function chamada(input, fim = 'sincrono') {
	const u = uso('Agent', { description: 'd', effort: 'high', ...input });
	const id = u.message.content[0].id;
	if (fim === 'erro') return [u, resultado(id, 'model inválido', true)];
	if (fim === 'sincrono') return [u, resultado(id, 'achados: 0')];
	const lancado = resultado(id, 'Async agent launched successfully.\nagentId: a1');
	const depois = { async: [], notificado: [usuario(aviso(id, 'completed'))], fila: [naFila(id)], falhou: [usuario(aviso(id, 'failed'))] }[fim];
	return [u, lancado, ...depois];
}
const revSicko = (fim) => chamada({ subagent_type: 'alicerce:comment-sicko', prompt: 'revise o diff', model: 'opus' }, fim);
const revPainel = (prompt = 'revise o diff', modelos = ['fable', 'opus'], fim) => modelos.flatMap((model) => chamada({ subagent_type: 'general-purpose', prompt, model }, fim));
const editaNoRepo = () => uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' });
function commitAceito(comando = 'git commit -m "feat: x"') {
	const u = uso('Bash', { command: comando });
	return [u, resultado(u.message.content[0].id, '[master abc] feat: x')];
}
function transcript(...partes) {
	fs.writeFileSync(tr, [usuario('oi'), ...partes.flat()].map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function subagente(...partes) {
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
	fs.mkdirSync(pastaSub, { recursive: true });
	fs.writeFileSync(path.join(pastaSub, 'agent-1.jsonl'), partes.flat().map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function portao(comando, extra = {}) {
	const r = spawnSync('node', [PORTAO], { input: typeof extra === 'string' ? extra : JSON.stringify({ session_id: 's', transcript_path: tr, cwd: repo, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando }, ...extra }), encoding: 'utf8' });
	if (r.status !== 0) return { veredito: `exit ${r.status}`, motivo: r.stderr };
	if (!r.stdout.trim()) return { veredito: 'livre', motivo: '' };
	const o = JSON.parse(r.stdout);
	if (o.hookSpecificOutput) return { veredito: o.hookSpecificOutput.permissionDecision, motivo: o.hookSpecificOutput.permissionDecisionReason };
	return { veredito: o.systemMessage ? 'avisa' : 'livre', motivo: o.systemMessage || '' };
}
const v = (comando, extra) => portao(comando, extra).veredito;

// 1. Sem sicko na janela, commit com arquivo fora dos logs no índice.
fs.writeFileSync(path.join(repo, 'a.js'), '2\n');
git('add', 'a.js');
transcript();
espera('portão: código no índice, sem revisão', v('git commit -m "feat: x"'), 'deny');
const negado = portao('git commit -m "feat: x"').motivo;
espera('portão: motivo cita o sicko', String(negado.includes('alicerce:comment-sicko')), 'true');
espera('portão: motivo cita o painel', String(/painel/.test(negado) && /fable/.test(negado)), 'true');
espera('portão: motivo aponta o playbook', String(negado.includes(path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md'))), 'true');
espera('portão: motivo explica a janela', String(negado.includes('última publicação aceita')), 'true');
espera('portão: motivo dá a saída do usuário', String(negado.includes('! git commit')), 'true');
// 2 a 5 e 9: a revisão na janela.
transcript(editaNoRepo(), revSicko(), revPainel());
espera('portão: sicko e par fable+opus concluídos', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko(), revPainel('revise o diff', ['opus']));
const soOpus = portao('git commit -m "feat: x"');
espera('portão: só opus nega', soOpus.veredito, 'deny');
espera('portão: só opus, motivo cita o painel e o fable', String(/painel/.test(soOpus.motivo) && /opus sem/.test(soOpus.motivo)), 'true');
transcript(editaNoRepo(), revSicko(), revPainel('revise o diff A', ['fable']), revPainel('revise o diff B', ['opus']));
espera('portão: par em prompts diferentes', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('async'), revPainel(undefined, undefined, 'async'));
espera('portão: revisão lançada sem conclusão', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('notificado'), revPainel(undefined, undefined, 'notificado'));
espera('portão: revisão concluída por task-notification', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko('fila'), revPainel(undefined, undefined, 'fila'));
espera('portão: task-notification que chega pela fila', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko('falhou'), revPainel(undefined, undefined, 'notificado'));
espera('portão: task-notification com outro status não conclui', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('erro'), revPainel());
espera('portão: Agent com erro não conta', v('git commit -m "feat: x"'), 'deny');
// 6. Commit só de log.
git('reset', '-q', 'a.js');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
fs.appendFileSync(path.join(repo, 'decisions.tsv'), '2026-03-01T10:00:00Z\tf\td\tw\te\tr\n');
git('add', 'decisions.tsv');
transcript();
espera('portão: commit só de log, sem mudança', v('git commit -m "chore: trilha"'), 'livre');
subagente(uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' }));
transcript();
espera('portão: commit só de log, com Edit de subagente', v('git commit -m "chore: trilha"'), 'deny');
subagente(uso('Bash', { command: 'git add b.js && git commit -m "feat: b"' }));
transcript();
espera('portão: commit de subagente conta como mudança', v('git commit -m "chore: trilha"'), 'deny');
subagente(uso('Edit', { file_path: path.join(os.tmpdir(), 'fora.js'), old_string: '1', new_string: '2' }));
transcript();
espera('portão: Edit fora do projeto não conta', v('git commit -m "chore: trilha"'), 'livre');
subagente(Object.assign(uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' }), { timestamp: '2026-03-02T00:00:00.000Z' }));
transcript();
espera('portão: evento depois do fim do transcript principal não conta', v('git commit -m "chore: trilha"'), 'livre');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
espera('portão: git add . leva código', v('git add . && git commit -m "chore: trilha"'), 'deny');
fs.writeFileSync(path.join(repo, 'a.js'), '3\n');
espera('portão: -a com código na árvore', v('git commit -a -m "chore: trilha"'), 'deny');
espera('portão: sem -a, a árvore não conta', v('git commit -m "chore: trilha"'), 'livre');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
// 7. Subagente.
transcript(editaNoRepo());
espera('portão: entrada com agent_id', v('git commit -m "feat: x"', { agent_id: 'a1', agent_type: 'general-purpose' }), 'livre');
espera('portão: transcript de subagente', v('git commit -m "feat: x"', { transcript_path: path.join(pastaSub, 'agent-1.jsonl') }), 'livre');
// 8. Transcript ausente ou ilegível.
espera('portão: transcript ausente', v('git commit -m "feat: x"', { transcript_path: path.join(base, 'nao-existe.jsonl') }), 'avisa');
espera('portão: sem transcript_path', v('git commit -m "feat: x"', { transcript_path: undefined }), 'avisa');
espera('portão: transcript ilegível', v('git commit -m "feat: x"', { transcript_path: base }), 'avisa');
espera('portão: entrada ilegível', v('', 'não é json'), 'avisa');
// 10. Segunda publicação.
transcript(editaNoRepo(), revSicko(), revPainel(), commitAceito(), editaNoRepo());
espera('portão: mudança nova depois do commit aceito', v('git commit -m "feat: y"'), 'deny');
transcript(editaNoRepo(), revSicko(), revPainel(), commitAceito());
espera('portão: push logo depois do commit aceito', v('git push origin main'), 'livre');
const commitNegado = uso('Bash', { command: 'git commit -m "feat: x"' });
transcript(editaNoRepo(), revSicko(), revPainel(), commitNegado, resultado(commitNegado.message.content[0].id, 'negado pelo hook', true), editaNoRepo());
espera('portão: commit com erro não abre janela nova', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), uso('Bash', { command: 'git commit -m "feat: x"' }));
espera('portão: o próprio commit, ainda sem resultado, não abre janela nova', v('git commit -m "feat: x"'), 'deny');
// 11. Formas do comando.
transcript(editaNoRepo());
espera('portão: git -C pasta commit', v(`git -C ${repo} commit -m "feat: x"`), 'deny');
espera('portão: PowerShell', v('git commit -m "feat: x"', { tool_name: 'PowerShell' }), 'deny');
espera('portão: git add . && git commit', v('git add . && git commit -m "feat: x"'), 'deny');
espera('portão: comando com $(...)', v('git commit -m "$(cat msg.txt)"'), 'deny');
for (const c of ['git status', 'git log --oneline', 'git commit --dry-run -a', 'git merge --abort']) espera(`portão: ${c} não é publicação`, v(c), 'livre');
// 12. Mensagem do commit.
transcript(editaNoRepo(), revSicko(), revPainel());
const msgRuim = portao('git commit -m "arruma coisa"');
espera('portão: mensagem fora do formato', msgRuim.veredito, 'deny');
espera('portão: motivo dá o formato', String(msgRuim.motivo.includes('type(scope): subject') && !msgRuim.motivo.includes('comment-sicko')), 'true');
espera('portão: mensagem no formato', v('git commit -m "fix(hooks): arruma coisa"'), 'livre');
espera('portão: -F não confere a mensagem', v('git commit -F msg.txt'), 'livre');

// 13. Transcript real, cortado antes de cada commit de fechamento de fase.
const REAL = path.join(os.homedir(), '.claude', 'projects', 'C--Users-jbrav-source-pm-interview', '7f37361e-f11a-4a36-be16-a6e27f9f1682.jsonl');
if (!fs.existsSync(REAL)) {
	console.log('pulado: transcript real ausente nesta máquina');
} else {
	const copia = path.join(base, 'real.jsonl');
	fs.cpSync(REAL.replace(/\.jsonl$/, ''), path.join(base, 'real'), { recursive: true });
	const linhas = fs.readFileSync(REAL, 'utf8').split('\n');
	fs.writeFileSync(path.join(repo, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\nmodificado\n');
	git('reset', '-q');
	for (const corte of [635, 1457, 1853]) {
		fs.writeFileSync(copia, linhas.slice(0, corte - 1).join('\n') + '\n');
		const inicio = process.hrtime.bigint();
		const r = portao('git commit -a -m "chore: trilha"', { transcript_path: copia });
		const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
		espera(`portão: transcript real cortado antes da linha ${corte}`, r.veredito, 'deny');
		console.log(`tempo do hook no corte ${corte}: ${Math.round(ms)} ms`);
	}
}

fs.rmSync(base, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
