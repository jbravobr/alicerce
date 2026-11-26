const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const HOOKS = path.join(__dirname, '..', 'hooks');
let falhas = 0;

function guard(ev) {
	const r = spawnSync('node', [path.join(HOOKS, 'guard.js')], { input: typeof ev === 'string' ? ev : JSON.stringify(ev), encoding: 'utf8' });
	if (r.status !== 0) return `exit ${r.status}`;
	if (!r.stdout) return 'livre';
	return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
}
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}
const E = (p) => ({ tool_name: 'Edit', tool_input: { file_path: p } });
const W = (p) => ({ tool_name: 'Write', tool_input: { file_path: p, content: 'x' } });
const B = (c) => ({ tool_name: 'Bash', tool_input: { command: c } });
const P = (c) => ({ tool_name: 'PowerShell', tool_input: { command: c } });

espera('Edit decisions.tsv (Windows)', guard(E('C:\\repo\\decisions.tsv')), 'deny');
espera('Write decisions.tsv (posix)', guard(W('/repo/decisions.tsv')), 'deny');
espera('Edit .audit/x.tsv', guard(E('C:\\repo\\.audit\\tarefa.tsv')), 'deny');
espera('Edit outro.tsv', guard(E('C:\\repo\\dados\\outro.tsv')), 'livre');
espera('Edit mydecisions.tsv', guard(E('C:\\repo\\mydecisions.tsv')), 'livre');
espera('Edit .audit/nota-resume.md', guard(E('C:\\repo\\.audit\\x-resume.md')), 'livre');
espera('Write com conteúdo citando o log', guard({ tool_name: 'Write', tool_input: { file_path: 'a.md', content: 'file_path decisions.tsv' } }), 'livre');
espera('git push -f origin main', guard(B('git push -f origin main')), 'ask');
espera('git push origin -f', guard(B('git push origin -f')), 'ask');
espera('git -C . push --force', guard(B('git -C . push --force')), 'ask');
espera('git push --force-with-lease=main:abc', guard(P('git push --force-with-lease=main:abc origin main')), 'ask');
espera('git push -uf', guard(B('git push -uf origin x')), 'ask');
espera('git push origin +main', guard(B('git push origin +main')), 'ask');
espera('cd x && git push -f', guard(B('cd x && git push -f')), 'ask');
espera('git push origin main', guard(B('git push origin main')), 'livre');
espera('git push -u origin feature-fix', guard(B('git push -u origin feature-fix')), 'livre');
espera('git push --follow-tags', guard(P('git push --follow-tags')), 'livre');
espera('git status; rm -f x', guard(B('git status; rm -f x')), 'livre');
espera('git push; rm -f x', guard(B('git push; rm -f x')), 'livre');
// Escrita no log pelo shell: negada. Leitura e o script do log: livres.
espera('sh: echo >> decisions.tsv', guard(B('echo x >> decisions.tsv')), 'deny');
espera('sh: printf > ./decisions.tsv', guard(B('printf "a\\tb\\n" > ./decisions.tsv')), 'deny');
espera('sh: echo >> .audit/t.tsv', guard(B('echo x >>.audit/tarefa.tsv')), 'deny');
espera('sh: tee -a', guard(B('echo x | tee -a decisions.tsv')), 'deny');
espera('sh: sed -i', guard(B("sed -i 's/a/b/' decisions.tsv")), 'deny');
espera('sh: rm', guard(B('rm -f decisions.tsv')), 'deny');
espera('sh: mv', guard(B('mv decisions.tsv old.tsv')), 'deny');
espera('sh: cp para o log', guard(B('cp outro.tsv decisions.tsv')), 'deny');
espera('sh: truncate', guard(B('truncate -s 0 decisions.tsv')), 'deny');
espera('sh: git checkout --', guard(B('git checkout -- decisions.tsv')), 'deny');
espera('sh: git restore', guard(B('git restore decisions.tsv')), 'deny');
espera('ps: Add-Content', guard(P('Add-Content decisions.tsv "x"')), 'deny');
espera('ps: Set-Content caminho', guard(P("Set-Content -Path 'C:\\r\\decisions.tsv' -Value x")), 'deny');
espera('ps: Out-File -Append', guard(P('"x" | Out-File -Append decisions.tsv')), 'deny');
espera('ps: Remove-Item', guard(P('Remove-Item .\\.audit\\t.tsv')), 'deny');
espera('ps: Clear-Content', guard(P('Clear-Content decisions.tsv')), 'deny');
espera('ps: redirect', guard(P('"x" >> decisions.tsv')), 'deny');
espera('sh: cat', guard(B('cat decisions.tsv')), 'livre');
espera('sh: tail', guard(B('tail -5 decisions.tsv | cut -c1-80')), 'livre');
espera('sh: cat > outro', guard(B('cat decisions.tsv > /tmp/copia.tsv')), 'livre');
espera('sh: cp do log', guard(B('cp decisions.tsv /tmp/copia.tsv')), 'livre');
espera('sh: git add', guard(B('git add decisions.tsv .gitattributes')), 'livre');
espera('sh: git diff', guard(B('git diff -- decisions.tsv')), 'livre');
espera('ps: Get-Content', guard(P('Get-Content decisions.tsv -Tail 1')), 'livre');
espera('ps: script do log', guard(P('pwsh -NoProfile -File C:\\a\\scripts\\log.ps1 decisions.tsv f d w e r')), 'livre');
espera('sh: script do log em node', guard(B('node ~/.claude/alicerce/scripts/log.js decisions.tsv f d w e r')), 'livre');
espera('sh: grep com > no texto', guard(B("grep -c '>' decisions.tsv")), 'livre');
// Escapes apontados pela revisão de segurança: o guard nega o que não reconhece.
espera('esc: comentário cita o script', guard(B('echo x >> decisions.tsv # /scripts/log.ps1')), 'deny');
espera('esc: script e redirect', guard(B('node /a/scripts/log.js decisions.tsv a b c d e > decisions.tsv')), 'deny');
espera('esc: variável de ambiente', guard(B('FOO=1 rm decisions.tsv')), 'deny');
espera('esc: subshell', guard(B('(rm decisions.tsv)')), 'deny');
espera('esc: bash -c', guard(B('bash -c "rm decisions.tsv"')), 'deny');
espera('esc: xargs', guard(B('echo decisions.tsv | xargs rm')), 'deny');
espera('esc: python', guard(B('python -c "open(\'decisions.tsv\',\'a\').write(1)"')), 'deny');
espera('esc: pwsh -Command', guard(P('pwsh -Command "Add-Content decisions.tsv x"')), 'deny');
espera('esc: script por variável', guard(B('pwsh -NoProfile -File "$S" decisions.tsv a b c d e')), 'deny');
espera('esc: awk com print >', guard(B('awk \'{print > "decisions.tsv"}\' x')), 'deny');
espera('ler: head', guard(B('head -3 decisions.tsv')), 'livre');
espera('ler: wc', guard(B('wc -l decisions.tsv .audit/a.tsv')), 'livre');
espera('ler: git log', guard(B('git log --oneline -- decisions.tsv')), 'livre');
espera('ler: Select-String', guard(P('Select-String -Path decisions.tsv -Pattern open')), 'livre');
espera('ler: Import-Csv', guard(P('Import-Csv decisions.tsv -Delimiter "`t" | Measure-Object')), 'livre');
espera('ler: sem citar o log', guard(B('echo x >> outro.tsv')), 'livre');
espera('script: pwsh -File literal', guard(P('pwsh -NoProfile -File C:\\Users\\x\\.claude\\alicerce\\scripts\\log.ps1 C:\\r\\decisions.tsv f "d" "w" "e" r')), 'livre');

// Chamada Agent: exige a linha do worker.md, model e effort. Fork herda tudo.
const KICK = 'Leia C:\\Users\\x\\.claude\\alicerce\\worker.md antes de qualquer outra coisa.\n\nObjetivo: y';
const A = (i) => ({ tool_name: 'Agent', tool_input: { description: 'd', subagent_type: 'general-purpose', ...i } });
espera('agent completo', guard(A({ prompt: KICK, model: 'opus', effort: 'xhigh' })), 'livre');
espera('agent kickoff com barra normal', guard(A({ prompt: 'Leia ~/.claude/alicerce/worker.md antes de qualquer outra coisa.\nx', model: 'opus', effort: 'high' })), 'livre');
espera('agent sem kickoff', guard(A({ prompt: 'Objetivo: y', model: 'opus', effort: 'xhigh' })), 'deny');
espera('agent kickoff fora da 1ª linha', guard(A({ prompt: 'Objetivo: y\nLeia C:\\a\\alicerce\\worker.md antes', model: 'opus', effort: 'xhigh' })), 'deny');
espera('agent sem model', guard(A({ prompt: KICK, effort: 'xhigh' })), 'deny');
espera('agent sem effort', guard(A({ prompt: KICK, model: 'opus' })), 'deny');
espera('agent sem tipo', guard({ tool_name: 'Agent', tool_input: { prompt: KICK, model: 'opus', effort: 'high' } }), 'livre');
espera('agent fork', guard(A({ subagent_type: 'fork', prompt: 'continue' })), 'livre');
espera('agent linhas em branco antes', guard(A({ prompt: '\n\n' + KICK, model: 'opus', effort: 'high' })), 'livre');
espera('stdin inválido', guard('não é json'), 'livre');
espera('Read ignorado', guard({ tool_name: 'Read', tool_input: { file_path: 'decisions.tsv' } }), 'livre');

// session-start
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-ss-'));
function ss(args, ev) {
	const r = spawnSync('node', [path.join(HOOKS, 'session-start.js'), ...args], { input: JSON.stringify(ev), encoding: 'utf8' });
	return { status: r.status, out: r.stdout, err: r.stderr };
}
const ev = { session_id: 'sess-1', cwd: dir, transcript_path: 'C:\\t\\sess-1.jsonl' };
let r = ss(['--start'], ev);
espera('ss sem log: exit', String(r.status), '0');
espera('ss sem log: não cria arquivo', String(fs.existsSync(path.join(dir, 'decisions.tsv'))), 'false');
espera('ss sem log: informa sessão', String(r.out.includes('sess-1') && r.out.includes('sem linhas')), 'true');

const log = path.join(dir, 'decisions.tsv');
fs.writeFileSync(log, 'ts\tphase\tdecision\twhy\tevidence\tresult\n2026-01-01T00:00:00Z\tf\td\tw\te\tr\n2026-01-02T00:00:00Z\tf\td\tw\te\tr\n');
r = ss([], { ...ev, session_id: 'sess-2' });
espera('ss sem --start: não grava', String(fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length), '3');
r = ss(['--start'], { ...ev, session_id: 'sess-3' });
const linhas = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
espera('ss --start: grava 1 linha', String(linhas.length), '4');
const cols = linhas[3].split('\t');
espera('ss --start: 6 colunas', String(cols.length), '6');
espera('ss --start: fase start', cols[1], 'start');
espera('ss --start: faixa de ts', String(cols[2].includes('2026-01-01T00:00:00Z') && cols[2].includes('2026-01-02T00:00:00Z')), 'true');
espera('ss --start: evidência com sessão', cols[4], 'sessão sess-3');
espera('ss --start: avisa o modelo', String(r.out.includes('Não grave outra')), 'true');
console.log(linhas[3]);
r = ss(['--start'], {});
espera('ss stdin vazio: exit', String(r.status), '0');

fs.rmSync(dir, { recursive: true, force: true });

// stop: bloqueia a parada de uma sessão que editou o projeto sem registrar.
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-stop-'));
const tr = path.join(proj, 'transcript.jsonl');
const T0 = '2026-03-01T10:00:00.000Z';
function transcriptCom(edicoes) {
	const linhas = [{ type: 'user', timestamp: T0, message: { role: 'user', content: 'oi' } }];
	for (const [ferr, arq] of edicoes) {
		linhas.push({ type: 'assistant', timestamp: '2026-03-01T10:05:00.000Z', message: { role: 'assistant', content: [{ type: 'tool_use', name: ferr, input: { file_path: arq } }] } });
	}
	fs.writeFileSync(tr, linhas.map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function logCom(linhas) {
	fs.writeFileSync(path.join(proj, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\n' + linhas.map((l) => l.join('\t') + '\n').join(''));
}
function stop(extra = {}) {
	const r = spawnSync('node', [path.join(HOOKS, 'stop.js')], { input: JSON.stringify({ session_id: 's1', cwd: proj, transcript_path: tr, stop_hook_active: false, ...extra }), encoding: 'utf8' });
	if (r.status !== 0) return `exit ${r.status}`;
	if (!r.stdout.trim()) return 'para';
	const o = JSON.parse(r.stdout);
	return o.decision === 'block' ? 'bloqueia' : o.systemMessage ? 'avisa' : 'para';
}
const dentro = path.join(proj, 'src', 'a.js');
transcriptCom([]);
espera('stop: sem edição', stop(), 'para');
transcriptCom([['Edit', dentro]]);
espera('stop: editou, sem log', stop(), 'bloqueia');
espera('stop: editou, sem log, 2ª vez', stop({ stop_hook_active: true }), 'avisa');
logCom([['2026-03-01T09:00:00Z', 'f', 'd', 'w', 'e', 'r']]);
espera('stop: só linha anterior à sessão', stop(), 'bloqueia');
logCom([['2026-03-01T09:00:00Z', 'f', 'd', 'w', 'e', 'r'], ['2026-03-01T10:00:01Z', 'start', 'd', 'w', 'sessão s1', 'iniciada']]);
espera('stop: só a linha start', stop(), 'bloqueia');
logCom([['2026-03-01T10:06:00Z', 'f', 'd', 'w', 'e', 'r']]);
espera('stop: linha da sessão', stop(), 'para');
fs.rmSync(path.join(proj, 'decisions.tsv'));
fs.mkdirSync(path.join(proj, '.audit'));
fs.writeFileSync(path.join(proj, '.audit', 'tarefa.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\n2026-03-01T10:06:00Z\tf\td\tw\te\tr\n');
espera('stop: linha em .audit', stop(), 'para');
fs.rmSync(path.join(proj, '.audit'), { recursive: true });
transcriptCom([['Write', path.join(os.tmpdir(), 'fora-do-projeto.txt')]]);
espera('stop: editou fora do projeto', stop(), 'para');
transcriptCom([['Write', 'src/relativo.js']]);
espera('stop: caminho relativo conta como projeto', stop(), 'bloqueia');
espera('stop: transcript ausente', stop({ transcript_path: path.join(proj, 'nao-existe.jsonl') }), 'para');
espera('stop: stdin inválido', (() => { const r = spawnSync('node', [path.join(HOOKS, 'stop.js')], { input: 'x', encoding: 'utf8' }); return `${r.status}:${r.stdout}`; })(), '0:');
fs.rmSync(proj, { recursive: true, force: true });

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
