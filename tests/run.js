// Roda as suítes de unidade em paralelo e imprime a contagem medida.
// Uso: node tests/run.js [suíte.test.js ...]        Sem nome, roda todas. Sai com 1 se algum caso falhar.
// Todo número de casos citado em commit ou no log sai desta saída.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const TODAS = ['hooks.test.js', 'portao.test.js', 'install.test.js', 'log.test.js', 'adesao.test.js', 'plugin.test.js', 'fechamento.test.js', 'relatorio.test.js', 'propriedade.test.js', 'desligado.test.js', 'aceite/portao.aceite.js'].filter((f) => fs.existsSync(path.join(__dirname, f)));
const pedidas = process.argv.slice(2).map((f) => f.replace(/\\/g, '/').replace(/^(?:\.\/)?tests\//, ''));
const desconhecidas = pedidas.filter((f) => !TODAS.includes(f));
if (desconhecidas.length) {
	console.error(`suíte desconhecida: ${desconhecidas.join(', ')}`);
	process.exit(127);
}

const roda = (suite) => new Promise((pronto) => {
	const p = spawn(process.execPath, [path.join(__dirname, suite)], { cwd: os.tmpdir(), stdio: ['ignore', 'pipe', 'pipe'] });
	const saida = { stdout: '', stderr: '' };
	for (const canal of ['stdout', 'stderr']) p[canal].setEncoding('utf8').on('data', (d) => { saida[canal] += d; });
	p.on('close', (status) => pronto({ suite, status, ...saida }));
});

async function principal() {
	let ok = 0;
	let falhas = 0;
	for (const { suite, status, stdout, stderr } of await Promise.all((pedidas.length ? pedidas : TODAS).map(roda))) {
		const linhas = stdout.split('\n');
		const reprovadas = linhas.filter((l) => l.startsWith('FALHA'));
		const nOk = linhas.filter((l) => l.startsWith('ok ')).length;
		const quebrou = status !== 0 && !reprovadas.length;
		const nFalha = reprovadas.length + (quebrou ? 1 : 0);
		ok += nOk;
		falhas += nFalha;
		console.log(`${suite}: ${nOk} ok, ${nFalha} falha(s)`);
		for (const l of reprovadas) console.log(`  ${l}`);
		if (quebrou) console.log(`  saiu com ${status}: ${stderr.trim().split('\n').slice(0, 6).join('\n  ')}`);
	}
	console.log(`total: ${ok} ok, ${falhas} falha(s)`);
	process.exitCode = falhas ? 1 : 0;
}

principal();
