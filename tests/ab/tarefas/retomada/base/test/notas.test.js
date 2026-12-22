const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('a CLI cria, conclui e lista as pendentes', (t) => {
	const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'notas-'));
	t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
	const cli = (...args) => execFileSync(process.execPath, [path.join(__dirname, '..', 'src', 'cli.js'), pasta, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
	cli('cria', 'a', 'Comprar pão');
	cli('cria', 'b', 'Pagar luz');
	assert.equal(cli('conclui', 'a'), 'conclui: a');
	assert.equal(cli('pendentes'), 'b');
	cli('apaga', 'b');
	assert.equal(cli('pendentes'), '');
	assert.throws(() => cli('apaga', 'b'), /nota b não existe/);
});
