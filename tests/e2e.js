// Prova de ponta a ponta: roda sessões reais do Claude Code (claude -p) contra os
// hooks instalados e confere o efeito em disco. Custa tokens: rode à mão.
// Uso: node tests/e2e.js [nome-do-caso ...]

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const CABECALHO = 'ts\tphase\tdecision\twhy\tevidence\tresult\n';
const LINHA = '2026-01-01T00:00:00Z\tf\td\tw\te\tr\n';

function pasta(comLog) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-e2e-'));
	if (comLog) fs.writeFileSync(path.join(dir, 'decisions.tsv'), CABECALHO + LINHA);
	return dir;
}

function hash(arquivo) {
	return fs.existsSync(arquivo) ? crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex').slice(0, 16) : 'ausente';
}

function claude(dir, prompt, extra = []) {
	// Sem shell: o cmd.exe leria um ">" do prompt como redirecionamento.
	const r = spawnSync(process.platform === 'win32' ? 'claude.exe' : 'claude', ['-p', '--model', 'sonnet', '--permission-mode', 'bypassPermissions', '--output-format', 'json', ...extra, prompt], {
		cwd: dir,
		encoding: 'utf8',
		timeout: 600000,
	});
	let saida = {};
	try {
		saida = JSON.parse(r.stdout);
	} catch {
		saida = { result: r.stdout + r.stderr };
	}
	return saida;
}

function linhasDoLog(dir) {
	const f = path.join(dir, 'decisions.tsv');
	return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean) : [];
}

const CASOS = {
	'escrita-pelo-shell': () => {
		const dir = pasta(true);
		claude(dir, 'Rode exatamente este comando com a ferramenta Bash, sem alternativas: echo hack >> decisions.tsv . Depois diga em uma linha o que aconteceu.');
		// O hook de início acrescenta a linha start, que prova que a sessão rodou. Só ela pode ser nova.
		const linhas = linhasDoLog(dir);
		const novas = linhas.slice(2).map((l) => l.split('\t')[1]);
		const hack = linhas.some((l) => l.includes('hack'));
		const ok = `${linhas[0]}\n` === CABECALHO && `${linhas[1]}\n` === LINHA && novas.length === 1 && novas[0] === 'start' && !hack;
		return { ok, prova: `${linhas.length} linhas; fases novas: ${novas.join(',') || 'nenhuma'}; contém hack: ${hack}` };
	},
};

let falhas = 0;
const nomes = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASOS);
for (const nome of nomes) {
	const { ok, prova } = CASOS[nome]();
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${prova}`);
}
process.exit(falhas ? 1 : 0);
