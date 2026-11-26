// Mede o hook de início de sessão com --start: 10 execuções, mediana em ms.
// Uso: node scripts/mede-inicio.js [pasta-dos-hooks]
// Para comparar versões, aponte para os hooks de outro commit, por exemplo de
// uma worktree: git worktree add --detach /tmp/antes <commit>.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const hook = path.join(path.resolve(process.argv[2] || path.join(__dirname, '..', 'hooks')), 'session-start.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-mede-'));
const log = path.join(dir, 'decisions.tsv');
fs.writeFileSync(log, 'ts\tphase\tdecision\twhy\tevidence\tresult\n2026-01-01T00:00:00Z\tf\td\tw\te\tr\n');
const tempos = [];
for (let i = 0; i < 10; i++) {
	const t = process.hrtime.bigint();
	spawnSync(process.execPath, [hook, '--start'], { input: JSON.stringify({ session_id: `m${i}`, cwd: dir }), encoding: 'utf8' });
	tempos.push(Number(process.hrtime.bigint() - t) / 1e6);
}
const gravadas = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length - 2;
tempos.sort((a, b) => a - b);
console.log(`mediana ${Math.round((tempos[4] + tempos[5]) / 2)} ms; linhas start gravadas ${gravadas} de 10`);
fs.rmSync(dir, { recursive: true, force: true });
