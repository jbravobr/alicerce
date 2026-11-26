// Prova do script do log. Uso: node tests/log.test.js
// Enquanto o log.ps1 existir, cada caso também confere que os dois gravam os
// mesmos bytes, tirando o carimbo de tempo.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const JS = path.join(__dirname, '..', 'scripts', 'log.js');
const PS1 = path.join(__dirname, '..', 'scripts', 'log.ps1');
let falhas = 0;

function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${JSON.stringify(obtido)}${ok ? '' : ` (esperado ${JSON.stringify(esperado)})`}`);
}

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-log-'));
const semTs = (texto) => texto.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\t/gm, 'TS\t');

function grava(script, log, args) {
	const cmd = script.endsWith('.ps1') ? ['pwsh', ['-NoProfile', '-File', script, log, ...args]] : ['node', [script, log, ...args]];
	return spawnSync(cmd[0], cmd[1], { encoding: 'utf8' });
}

const CASOS = [
	['simples', ['fase', 'decisão', 'porquê', 'a.js:1', 'ok']],
	['tab e quebras viram espaço', ['f', 'a\tb', 'c\nd', 'e\r\nf', 'r']],
	['fórmula ganha aspa', ['=1+1', '+x', '-y', '@z', 'normal']],
	['acentos e símbolos', ['ação', 'não', 'é', 'ç ü ß ✓', 'ok']],
	['célula vazia', ['f', '', 'w', 'e', 'r']],
];

const temPs1 = fs.existsSync(PS1);
for (const [nome, args] of CASOS) {
	const logJs = path.join(pasta, `js-${nome}`, 'decisions.tsv');
	const r1 = grava(JS, logJs, args);
	espera(`${nome}: sai com 0`, r1.status, 0);
	const texto = fs.readFileSync(logJs, 'utf8');
	espera(`${nome}: cabeçalho e uma linha`, texto.split('\n').filter(Boolean).length, 2);
	espera(`${nome}: seis células`, texto.split('\n')[1].split('\t').length, 6);
	// Gabarito: a saída do log.ps1 do commit a215139 para a mesma entrada, sem o carimbo.
	const gabarito = fs.readFileSync(path.join(__dirname, 'gabarito-log-ps1', `${nome}.tsv`), 'utf8');
	espera(`${nome}: mesmos bytes que o log.ps1 (gabarito)`, semTs(texto), gabarito);
	if (temPs1) {
		const logPs = path.join(pasta, `ps-${nome}`, 'decisions.tsv');
		grava(PS1, logPs, args);
		espera(`${nome}: mesmos bytes que o log.ps1`, semTs(texto), semTs(fs.readFileSync(logPs, 'utf8')));
	}
}

const log = path.join(pasta, 'acrescimo', 'decisions.tsv');
grava(JS, log, ['a', 'b', 'c', 'd', 'e']);
grava(JS, log, ['a', 'b', 'c', 'd', 'e']);
const bytes = fs.readFileSync(log);
espera('acréscimo: um cabeçalho e duas linhas', bytes.toString('utf8').split('\n').filter(Boolean).length, 3);
espera('acréscimo: sem BOM', bytes[0] === 0xef, false);
espera('acréscimo: sem CR', bytes.includes(0x0d), false);
espera('acréscimo: termina em LF', bytes[bytes.length - 1], 0x0a);
espera('ts: formato UTC', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(bytes.toString('utf8').split('\n')[1].split('\t')[0]), true);
const errado = spawnSync('node', [JS, log, 'só', 'quatro', 'args'], { encoding: 'utf8' });
espera('uso: sai com 1', errado.status, 1);
espera('uso: mensagem', /uso: log\.js/.test(errado.stderr), true);
espera('uso: não grava', fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).length, 3);

fs.rmSync(pasta, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
