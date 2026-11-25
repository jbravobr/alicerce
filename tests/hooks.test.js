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
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
