// Roda as suítes de unidade e imprime a contagem medida.
// Uso: node tests/run.js [suíte.test.js ...]        Sem nome, roda todas. Sai com 1 se algum caso falhar.
// Todo número de casos citado em commit ou no log sai desta saída.

const path = require('path');
const { spawnSync } = require('child_process');

const TODAS = ['hooks.test.js', 'portao.test.js', 'install.test.js', 'log.test.js', 'adesao.test.js', 'plugin.test.js', 'fechamento.test.js', 'relatorio.test.js', 'propriedade.test.js', 'desligado.test.js', 'aceite/portao.aceite.js'].filter((f) => require('fs').existsSync(path.join(__dirname, f)));
const pedidas = process.argv.slice(2).map((f) => f.replace(/\\/g, '/').replace(/^(?:\.\/)?tests\//, ''));
const desconhecidas = pedidas.filter((f) => !TODAS.includes(f));
if (desconhecidas.length) {
	console.error(`suíte desconhecida: ${desconhecidas.join(', ')}`);
	process.exit(127);
}
const SUITES = pedidas.length ? pedidas : TODAS;
let ok = 0;
let falhas = 0;
for (const suite of SUITES) {
	const r = spawnSync('node', [path.join(__dirname, suite)], { encoding: 'utf8', cwd: require('os').tmpdir() });
	const linhas = r.stdout.split('\n');
	const nOk = linhas.filter((l) => l.startsWith('ok ')).length;
	const nFalha = linhas.filter((l) => l.startsWith('FALHA')).length + (r.status !== 0 && !linhas.some((l) => l.startsWith('FALHA')) ? 1 : 0);
	ok += nOk;
	falhas += nFalha;
	console.log(`${suite}: ${nOk} ok, ${nFalha} falha(s)`);
	for (const l of linhas.filter((x) => x.startsWith('FALHA'))) console.log(`  ${l}`);
	if (r.status !== 0 && nFalha === 1 && !linhas.some((l) => l.startsWith('FALHA'))) console.log(`  saiu com ${r.status}: ${r.stderr.split('\n')[0]}`);
}
console.log(`total: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
