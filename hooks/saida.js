// Compara duas saídas vermelhas da suíte: a de antes da mudança e a de agora. Uma linha nova é
// suspeita até prova em contrário, então um formato desconhecido nega em vez de liberar.

const FALHA = /[✖✗✕×●]|^\s*\d+\) |\bnot ok\b|\bfail(?:ed|s)?\b|\bcom falha\b|^ERROR /i;

const PASSOU = [
	/^\s*[✔✓√] /,
	/^\s*ok(?: \d+)?(?: - |\t| {2,})/,
	/^\s*--- PASS: /,
	/^=== (?:RUN|PAUSE|CONT|NAME) /,
	/^PASS(?:\s|$)/,
	/^test .* \.\.\. (?:ok|ignored)$/,
	/^\S+\.py::.* (?:PASSED|SKIPPED|XFAIL)(?:\s+\[\s*\d+%\])?$/,
	/^(?:\S+\.py )?[.sx]+(?:\s+\[\s*\d+%\])?$/,
	/ > .* (?:PASSED|SKIPPED)$/,
	/^\s*(?:Passed|Aprovado) .*\[[^\]]*\]$/,
];

const RUIDO = [
	/^\s*$/,
	/^\?\s+\S+\s+\[no test files\]$/,
	/^running \d+ tests?$/,
	/^Ran \d+ tests? in [\d.]+s$/,
	/^\s*(?:Compiling|Finished|Running|Doc-tests|Blocking) /,
	/^\s*▶ /,
	/^\s*# Subtest: /,
	/^\s*1\.\.\d+$/,
	/^(?:collecting \.\.\. )?collected \d+ items?$/,
	/^\s*(?:---|\.\.\.|duration_ms: [\d.]+|type: '(?:test|suite)')$/,
	/^\s*(?:Start at|Duration|Time:|Snapshots:) /,
	/^[ℹ#] (?:tests|suites|pass|cancelled 0|skipped|todo|duration_ms) ?[\d.]*$/,
];

const RESUMO = [
	/^=* ?(?:\d+ (?:failed|passed|errors?|skipped|warnings?|xfailed|xpassed|deselected)(?:, | ))+in [\d.]+s\b.*$/,
	/^\s*(?:Tests|Test Files|Test Suites):?\s+\d+,? .*$/,
	/^\d+ examples?, \d+ failures?\b.*$/,
	/^\s*\d+ (?:passing|failing|pending)\b.*$/,
	/^[ℹ#] fail \d+$/,
	/^test result: .*$/,
	/^\d+ tests? completed, .*$/,
	/^\s*(?:Failed!|Com falha!) .*$/,
	/^ ❯ \S+ \(\d+ tests?\b.*\).*$/,
];
const CONTAGEM = /(\d+) (failed|failing|failures?|errors?)\b|\b(fail|failed|failures|errors|com falha):? +(\d+)/gi;

const semVariacao = (linha) => linha
	.replace(/\r$/, '')
	.replace(/0x[0-9a-f]{9,16}\b|(?<=\bpc=|\+)0x[0-9a-f]+/gi, '0x')
	.replace(/-[0-9a-f]{16}\b/g, '')
	.replace(/duration_ms:? [\d.]+/, 'duration_ms')
	.replace(/^(\s*not ok) \d+/, '$1')
	.replace(/^(thread '.*') \(\d+\) (?=panicked at )/, '$1 ')
	.replace(/^(\s*)\d+\) /, '$1) ')
	.replace(/^\[xUnit\.net [\d:.]+\]/, '')
	.replace(/^((?:FAILED|ERROR) \S+?(?:\[.*\])?) - .*$/, '$1')
	.replace(/\s+\[\s*\d+%\]$/, '')
	// Nestas linhas o executor não põe a duração, então o que parece uma faz parte do nome do teste.
	.replace(/^(?!\s*●|(?:FAILED|ERROR) | FAIL .* > )(.*?)\s*[([](?:< ?)?\d+(?:[.,]\d+)?\s*(?:ms|µs|s|m)[)\]]$/, '$1')
	.replace(/^(FAIL\t\S+)\t[\d.]+s$/, '$1')
	.replace(/^(BUILD FAILED in) .*$/, '$1')
	.replace(/^(\s*[×✖✕✗] .*?) \d+ms$/, '$1')
	.replace(/\s+\d+ \/ \d+ \(\s*\d+%\)$/, '')
	.trimEnd();

const casa = (padroes, linha) => padroes.some((p) => p.test(linha));

const progresso = (linha) => /^(?:\S+\.py )?[.FEsxX]+$/.test(linha) && !/^[A-Z]+$/i.test(linha);

function contagens(linha) {
	return [...linha.matchAll(CONTAGEM)].map((m) => ({ tipo: (m[2] ?? m[3]).toLowerCase(), n: Number(m[1] ?? m[4]) }));
}

// O título de um grupo é a linha seguida de outra mais recuada que passou ou que também é título.
function titulos(linhas) {
	const recuo = (l) => /^\s*/.exec(l)[0].length;
	const sao = new Set();
	let seguinte;
	for (let i = linhas.length - 1; i >= 0; i--) {
		if (!linhas[i].trim()) continue;
		if (seguinte !== undefined && !FALHA.test(linhas[i]) && recuo(linhas[seguinte]) > recuo(linhas[i]) && (sao.has(seguinte) || casa(PASSOU, linhas[seguinte]))) sao.add(i);
		seguinte = i;
	}
	return sao;
}

function linhasNovas(antes, agora) {
	const separa = (saida) => saida.split('\n').map((l) => l.replace(/\r$/, ''));
	const vistas = new Map();
	const teto = new Map();
	for (const linha of separa(antes)) {
		const chave = semVariacao(linha);
		vistas.set(chave, (vistas.get(chave) ?? 0) + 1);
		if (casa(RESUMO, linha)) for (const { tipo, n } of contagens(linha)) teto.set(tipo, Math.max(teto.get(tipo) ?? 0, n));
	}
	const linhas = separa(agora);
	const deGrupo = titulos(linhas);
	return linhas.filter((linha, i) => {
		if (casa(RESUMO, linha)) return contagens(linha).some(({ tipo, n }) => n > (teto.get(tipo) ?? 0));
		if (casa(PASSOU, linha) || casa(RUIDO, linha) || deGrupo.has(i)) return false;
		const chave = semVariacao(linha);
		if (progresso(chave)) return ![...vistas.keys()].some((v) => progresso(v) && v.replace(/\./g, '') === chave.replace(/\./g, ''));
		const restam = vistas.get(chave) ?? 0;
		if (restam && FALHA.test(linha)) vistas.set(chave, restam - 1);
		return !restam;
	});
}

// Uma saída incompleta pode esconder a falha nova.
function incompleta(saidas) {
	if (saidas.some((s) => /\[\d+ characters truncated\]|<persisted-output>|Output too large/.test(s))) return 'a suíte veio com a saída cortada, e o corte pode esconder uma falha nova. Use um `teste` que escreva menos';
	if (saidas.some((s) => /stopping after \d+ failures?/.test(s) || (/error: test failed, to rerun pass/.test(s) && !/\d+ targets? failed/.test(s)))) return 'a suíte parou na primeira falha e não rodou o resto. Use um `teste` que rode tudo, como `cargo test --no-fail-fast`';
	if (saidas.some((s) => /Interrupted: \d+ errors? during collection/.test(s))) return 'a suíte parou na coleta e não rodou os testes. Use um `teste` que rode tudo, como `pytest --continue-on-collection-errors`';
	return undefined;
}

module.exports = { linhasNovas, incompleta };
