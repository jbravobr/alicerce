const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTAO = path.join(__dirname, '..', '..', 'hooks', 'portao.js');
const LOG_JS = path.join(__dirname, '..', '..', 'scripts', 'log.js').replace(/\\/g, '/');
const COM_ACEITE = { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', risco: [], aceite: ['features'] };

let falhas = 0;
const restos = [];
function cenario(requisito, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${requisito}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

function projeto(config) {
	const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-aceite-'));
	restos.push(raiz, `${raiz}.jsonl`);
	const git = (...args) => spawnSync('git', args, { cwd: raiz, encoding: 'utf8' });
	const grava = (arquivo, texto) => {
		fs.mkdirSync(path.dirname(path.join(raiz, arquivo)), { recursive: true });
		fs.writeFileSync(path.join(raiz, arquivo), texto);
	};
	git('init', '-q');
	git('config', 'user.email', 't@t');
	git('config', 'user.name', 't');
	grava('decisions.tsv', 'ts\tphase\tdecision\twhy\tevidence\tresult\n');
	grava('src/a.js', '1\n');
	grava('.claude/alicerce.json', JSON.stringify(config));
	git('add', '.');
	git('commit', '-q', '-m', 'chore: base');

	let relogio = Date.parse('2026-03-01T10:00:00Z');
	let ids = 0;
	const linhas = [];
	const ts = () => new Date((relogio += 1000)).toISOString();
	const usa = (name, input, texto = 'ok', erro = false) => {
		const id = `toolu_${++ids}`;
		linhas.push({ type: 'assistant', timestamp: ts(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
		linhas.push({ type: 'user', timestamp: ts(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: texto }], ...(erro ? { is_error: true } : {}) }] } });
	};
	const atalho = `${raiz}-atalho`;
	const passos = {
		atalho,
		criaAtalho(subpasta = '.') {
			fs.symlinkSync(path.join(raiz, subpasta), atalho, 'junction');
			restos.unshift(atalho);
			return passos;
		},
		edita(arquivo, texto, pasta = raiz) {
			grava(arquivo, texto);
			usa('Edit', { file_path: path.join(pasta, arquivo), old_string: 'x', new_string: 'y' });
			git('add', arquivo);
			return passos;
		},
		editaEmWorktreeApagada(nome, arquivo, pasta = raiz) {
			const worktree = path.resolve(raiz, nome);
			git('worktree', 'add', '-q', '--detach', worktree);
			passos.editaFora(path.resolve(pasta, nome, arquivo));
			fs.rmSync(worktree, { recursive: true, force: true });
			return passos;
		},
		editaFora(arquivo) {
			usa('Edit', { file_path: arquivo, old_string: 'x', new_string: 'y' });
			return passos;
		},
		roda(comando, passou) {
			usa('Bash', { command: comando }, passou ? 'ok' : 'Exit code 1\n1 falha', !passou);
			return passos;
		},
		revisa() {
			usa('Agent', { subagent_type: 'general-purpose', model: 'opus', prompt: 'Papel: revisao\nleia o diff' }, 'nenhum achado');
			return passos;
		},
		noDisco(arquivo, texto) {
			grava(arquivo, texto);
			return passos;
		},
		suite(passou, saida) {
			const entrada = { session_id: 's', transcript_path: `${raiz}.jsonl`, cwd: raiz, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: `toolu_${ids + 1}`, tool_input: { command: 'npm test' } };
			spawnSync('node', [PORTAO], { input: JSON.stringify(entrada), encoding: 'utf8' });
			usa('Bash', { command: 'npm test' }, passou ? saida : `Exit code 1\n${saida}`, !passou);
			return passos;
		},
		suiteVerde: () =>passos.roda('npm test', true),
		registra(fase, resultado, motivo, evidencia = '-') {
			usa('Bash', { command: `node ${LOG_JS} decisions.tsv ${fase} "avaliei" "${motivo}" "${evidencia}" "${resultado}"` }, '');
			return passos;
		},
		avalia: () => passos.registra('propriedade', 'não vale', 'só texto').registra('mutacao', 'não vale', 'só texto'),
		publica(comando, cwd = raiz) {
			const transcript = `${raiz}.jsonl`;
			const oi = { type: 'user', timestamp: '2026-03-01T00:00:00.000Z', message: { role: 'user', content: 'oi' } };
			fs.writeFileSync(transcript, [oi, ...linhas].map((l) => JSON.stringify(l)).join('\n') + '\n');
			const entrada = { session_id: 's', transcript_path: transcript, cwd, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando } };
			const r = spawnSync('node', [PORTAO], { input: JSON.stringify(entrada), encoding: 'utf8' });
			const saida = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : undefined;
			return { decisao: saida?.permissionDecision ?? 'livre', motivo: saida?.permissionDecisionReason ?? '' };
		},
	};
	return passos;
}

const FEAT = 'git commit -m "feat: saudação"';
const negadoPor = (trecho) => (r) => (r.decisao === 'deny' && r.motivo.includes(trecho) ? 'negado' : `${r.decisao}: ${r.motivo.slice(0, 160)}`);
const semVerde = negadoPor('falta o teste verde');
const semAceite = negadoPor('falta o teste de aceite');
const desligado = negadoPor('acrescenta teste desligado');

cenario(
	'um commit de código sem teste verde depois da mudança é negado',
	semVerde(projeto(COM_ACEITE).edita('src/a.js', '2\n').avalia().publica('git commit -m "chore: x"')),
	'negado',
);

cenario(
	'um commit de código com a suíte verde depois da mudança é liberado',
	projeto(COM_ACEITE).edita('src/a.js', '2\n').suiteVerde().publica('git commit -m "chore: x"').decisao,
	'livre',
);

const semDeclarar = projeto({ semLint: 'x', teste: 'npm test', risco: [] }).edita('src/a.js', '2\n').suiteVerde().publica('git commit -m "chore: x"');
cenario('um projeto que não declara aceite nem semAceite tem os commits de código negados, com o pedido de rodar /alicerce:setup', negadoPor('não declara os testes de aceite')(semDeclarar), 'negado');

cenario(
	'um feat sem teste de aceite é negado',
	semAceite(projeto(COM_ACEITE).edita('src/a.js', '2\n').suiteVerde().avalia().publica(FEAT)),
	'negado',
);

cenario(
	'um feat com o teste de aceite vermelho antes do código e verde depois é liberado',
	projeto(COM_ACEITE)
		.edita('features/saudacao.test.js', 'teste\n')
		.roda('npx vitest run features/saudacao.test.js', false)
		.edita('src/a.js', '2\n')
		.roda('npx vitest run features/saudacao.test.js', true)
		.suiteVerde()
		.avalia()
		.publica(FEAT).decisao,
	'livre',
);

cenario(
	'um feat cujo teste de aceite nunca falhou é negado',
	semAceite(projeto(COM_ACEITE)
		.edita('features/saudacao.test.js', 'teste\n')
		.roda('npx vitest run features/saudacao.test.js', true)
		.edita('src/a.js', '2\n')
		.roda('npx vitest run features/saudacao.test.js', true)
		.suiteVerde()
		.avalia()
		.publica(FEAT)),
	'negado',
);

cenario(
	'um feat que nenhum critério de aceite cobre passa com o motivo registrado',
	projeto(COM_ACEITE).edita('src/a.js', '2\n').suiteVerde().avalia().registra('aceite', 'não vale', 'só renomeia uma variável interna').publica(FEAT).decisao,
	'livre',
);

cenario(
	'um fix não pede teste de aceite',
	projeto(COM_ACEITE)
		.roda('npx vitest run src/a.test.js', false)
		.edita('src/a.js', '2\n')
		.roda('npx vitest run src/a.test.js', true)
		.suiteVerde()
		.avalia()
		.publica('git commit -m "fix: x"').decisao,
	'livre',
);

const desliga = projeto(COM_ACEITE).edita('src/a.test.js', "it.skip('soma', () => {});\n").suiteVerde().publica('git commit -m "test: x"');
cenario('um commit que desliga um teste é negado, citando a linha', negadoPor("it.skip('soma'")(desliga), 'negado');
cenario('a negação diz que o commit desliga teste', desligado(desliga), 'negado');

cenario(
	'um commit que desliga um teste passa com o motivo registrado',
	projeto(COM_ACEITE).edita('src/a.test.js', "it.skip('soma', () => {});\n").suiteVerde().registra('teste-desligado', 'justificado', 'a API externa está fora do ar').publica('git commit -m "test: x"').decisao,
	'livre',
);

const COM_RISCO = { ...COM_ACEITE, risco: ['src'] };
const COM_REVISAO = { ...COM_RISCO, revisao: true };
const noRisco = (config) => projeto(config).edita('src/a.js', '2\n').suiteVerde();
const semRevisao = negadoPor('falta a leitura');

cenario(
	'uma mudança em caminho de risco passa sem revisão num projeto que não a pede',
	noRisco(COM_RISCO).publica('git commit -m "refactor: x"').decisao,
	'livre',
);

cenario(
	'uma mudança em caminho de risco sem revisão é negada num projeto que a pede',
	semRevisao(noRisco(COM_REVISAO).publica('git commit -m "refactor: x"')),
	'negado',
);

cenario(
	'uma mudança em caminho de risco revisada passa num projeto que pede revisão',
	noRisco(COM_REVISAO).revisa().publica('git commit -m "refactor: x"').decisao,
	'livre',
);

cenario(
	'um fix em caminho de risco pede a mutação mesmo num projeto que não pede revisão',
	negadoPor('falta avaliar o teste de mutação')(noRisco(COM_RISCO).registra('propriedade', 'não vale', 'só texto').publica('git commit -m "fix: x"')),
	'negado',
);

for (const revisao of ['sim', null]) cenario(
	`um projeto com revisao igual a ${revisao} tem os commits de código negados`,
	negadoPor('"revisao" do')(noRisco({ ...COM_RISCO, revisao }).revisa().publica('git commit -m "refactor: x"')),
	'negado',
);

const editaPeloAtalho = () => {
	const p = projeto(COM_ACEITE).criaAtalho().suiteVerde();
	return p.edita('src/a.js', '2\n', p.atalho);
};

cenario(
	'uma mudança feita por outro nome da pasta do projeto derruba o verde anterior',
	semVerde(editaPeloAtalho().publica('git commit -m "chore: x"')),
	'negado',
);

cenario(
	'uma mudança feita por outro nome da pasta passa com a suíte verde depois dela',
	editaPeloAtalho().suiteVerde().publica('git commit -m "chore: x"').decisao,
	'livre',
);

const peloAtalho = projeto(COM_ACEITE).criaAtalho().edita('src/a.js', '2\n').suiteVerde();
cenario(
	'escrever um arquivo por outro nome da pasta e fazer o commit no mesmo comando é negado',
	negadoPor('escreve arquivo antes do commit')(peloAtalho.publica(`echo 3 > ${peloAtalho.atalho.replace(/\\/g, '/')}/src/novo.js && git commit -m "chore: x"`)),
	'negado',
);

cenario(
	'um commit feito a partir de outro nome da pasta sem teste verde é negado',
	semVerde(peloAtalho.edita('src/a.js', '3\n').publica('git commit -m "chore: x"', peloAtalho.atalho)),
	'negado',
);

cenario(
	'uma mudança fora do projeto não derruba o verde',
	projeto(COM_ACEITE).edita('src/a.js', '2\n').suiteVerde().editaFora(path.join(os.tmpdir(), 'fora-do-projeto.js')).publica('git commit -m "chore: x"').decisao,
	'livre',
);

cenario(
	'um teste focado fora do projeto não vale como teste de aceite',
	semAceite(projeto(COM_ACEITE)
		.edita('features/s.test.js', 'teste\n')
		.roda('npx vitest run /features/fora.test.js', false)
		.edita('src/a.js', '2\n')
		.roda('npx vitest run /features/fora.test.js', true)
		.suiteVerde()
		.avalia()
		.publica(FEAT)),
	'negado',
);

const numaSubpasta = projeto({ ...COM_ACEITE, semTeste: ['docs'] }).edita('src/docs/n.js', '1\n').criaAtalho('src').suiteVerde().edita('src/docs/n.js', '2\n');
cenario(
	'com a sessão num atalho para uma subpasta, a mudança mantém o caminho dela no projeto',
	semVerde(numaSubpasta.publica('git commit -m "chore: x"', numaSubpasta.atalho)),
	'negado',
);

for (const [onde, nome] of [['ao lado do projeto', `../${path.basename(fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-irma-')))}/w`], ['dentro do projeto', '.claude/worktrees/w']]) {
	const p = projeto({ ...COM_ACEITE, semTeste: ['.claude/worktrees'] }).edita('src/a.js', '2\n').suiteVerde();
	if (nome.startsWith('..')) restos.push(path.dirname(path.resolve(os.tmpdir(), 'x', nome)));
	cenario(
		`uma mudança numa worktree ${onde}, já apagada, derruba o verde`,
		semVerde(p.editaEmWorktreeApagada(nome, 'src/b.js').publica('git commit -m "chore: x"')),
		'negado',
	);
}

const aninhadaPeloAtalho = projeto({ ...COM_ACEITE, semTeste: ['.claude/worktrees'] }).edita('src/a.js', '2\n').suiteVerde().criaAtalho();
cenario(
	'uma mudança numa worktree dentro do projeto derruba o verde quando a sessão usa outro nome da pasta',
	semVerde(aninhadaPeloAtalho.editaEmWorktreeApagada('.claude/worktrees/w', 'src/b.js', aninhadaPeloAtalho.atalho).publica('git commit -m "chore: x"', aninhadaPeloAtalho.atalho)),
	'negado',
);

const nomeadoPeloAtalho = projeto({ ...COM_ACEITE, semTeste: ['docs'] }).edita('src/docs/n.js', '1\n').criaAtalho('src').suiteVerde();
cenario(
	'com a sessão num atalho para uma subpasta, um arquivo nomeado pelo atalho mantém o caminho dele no projeto',
	semVerde(nomeadoPeloAtalho.noDisco('src/docs/n.js', '2\n').editaFora(path.join(nomeadoPeloAtalho.atalho, 'docs', 'n.js')).publica('git commit -am "chore: x"', nomeadoPeloAtalho.atalho)),
	'negado',
);

const naRede = projeto(COM_ACEITE).edita('src/a.js', '2\n').editaFora('\\\\192.0.2.7\\share\\x.md');
const inicio = Date.now();
const decisaoNaRede = semVerde(naRede.publica('git commit -m "chore: x"'));
cenario('um arquivo num servidor de rede fora do ar não atrasa o portão', `${decisaoNaRede} ${Date.now() - inicio < 10000 ? 'a tempo' : 'tarde'}`, 'negado a tempo');

const FALHA_ALHEIA = 'feriado na sexta cai na segunda';
const FOCADO = 'npx vitest run src/a.test.js';
const comVermelha = (p, evidencia = FALHA_ALHEIA) => p.registra('suite-vermelha', 'justificado', 'a falha é de outro módulo', evidencia);
const vermelhaDesdeAntes = () => projeto(COM_ACEITE).suite(false, `1 falha: ${FALHA_ALHEIA}`).edita('src/a.js', '2\n').suite(false, `1 falha: ${FALHA_ALHEIA}`);
const REFACTOR = 'git commit -m "refactor: x"';

cenario(
	'com a suíte já vermelha sem a mudança, o commit passa com o teste focado verde e o motivo registrado',
	comVermelha(vermelhaDesdeAntes().roda(FOCADO, true)).publica(REFACTOR).decisao,
	'livre',
);

cenario(
	'a prova de que a suíte já estava vermelha pode vir depois, com a mudança guardada',
	comVermelha(projeto(COM_ACEITE)
		.edita('src/a.js', '2\n').roda(FOCADO, true).suite(false, FALHA_ALHEIA)
		.noDisco('src/a.js', '1\n').suite(false, FALHA_ALHEIA)
		.noDisco('src/a.js', '2\n')).publica(REFACTOR).decisao,
	'livre',
);

for (const [falta, montado] of [
	['o motivo registrado', () => vermelhaDesdeAntes().roda(FOCADO, true)],
	['o teste focado', () => comVermelha(vermelhaDesdeAntes())],
	['o teste focado verde', () => comVermelha(vermelhaDesdeAntes().roda(FOCADO, true).roda(FOCADO, false))],
	['a suíte rodada sem a mudança', () => comVermelha(projeto(COM_ACEITE).edita('src/a.js', '2\n').suite(false, FALHA_ALHEIA).roda(FOCADO, true))],
	['a suíte rodada com a mudança', () => comVermelha(projeto(COM_ACEITE).suite(false, FALHA_ALHEIA).edita('src/a.js', '2\n').roda(FOCADO, true))],
	['o mesmo teste falhando sem a mudança', () => comVermelha(projeto(COM_ACEITE).suite(false, 'outro teste').edita('src/a.js', '2\n').suite(false, FALHA_ALHEIA).roda(FOCADO, true))],
	['a suíte vermelha sem a mudança', () => comVermelha(projeto(COM_ACEITE).suite(true, FALHA_ALHEIA).edita('src/a.js', '2\n').suite(false, FALHA_ALHEIA).roda(FOCADO, true))],
	['o nome do teste que falha', () => comVermelha(vermelhaDesdeAntes().roda(FOCADO, true), '-')],
]) cenario(`com a suíte vermelha, o commit sem ${falta} é negado`, semVerde(montado().publica(REFACTOR)), 'negado');

const comSaidas = (antes, agora) => comVermelha(projeto(COM_ACEITE).suite(false, antes).edita('src/a.js', '2\n').suite(false, agora).roda(FOCADO, true));
for (const [executor, antes, agora, nova] of [
	['node', `✖ ${FALHA_ALHEIA} (1.2ms)\nℹ fail 1`, `✔ mostra failed na tela (2ms)\n✖ ${FALHA_ALHEIA} (30.1ms)\nℹ fail 1`, '✖ soma (1ms)'],
	['pytest', `FAILED tests/a.py::t1 - ${FALHA_ALHEIA}\n=== 1 failed, 2 passed in 0.02s ===`, `FAILED tests/a.py::t1 - ${FALHA_ALHEIA}\n== 1 failed, 12 passed in 10.31s ==`, 'FAILED tests/a.py::t2 - soma'],
	['go', `--- FAIL: ${FALHA_ALHEIA} (0.00s)\nFAIL`, `--- FAIL: ${FALHA_ALHEIA} (1.20s)\nFAIL`, '--- FAIL: TestSoma (0.00s)'],
	['mocha', `  1 failing\n    1) ${FALHA_ALHEIA}`, `  1 failing\n    1) ${FALHA_ALHEIA}`, '    2) soma dois números'],
	['dotnet em português', `  Com falha ${FALHA_ALHEIA} [10 ms]\nCom falha! – Com falha: 1, Aprovado: 1`, `  Com falha ${FALHA_ALHEIA} [22 ms]\nCom falha! – Com falha: 1, Aprovado: 2`, '  Com falha Soma [1 ms]'],
	['vitest', ` ❯ a.test.js (1 test | 1 failed) 4ms\n   × ${FALHA_ALHEIA} 3ms\n Tests  1 failed (1)`, ` ❯ a.test.js (2 tests | 1 failed) 9ms\n   × ${FALHA_ALHEIA} 5ms\n Tests  1 failed | 1 passed (2)`, '   × soma 1ms'],
	['jest', `  ● ${FALHA_ALHEIA}\nTests:       1 failed, 1 total`, `  ● ${FALHA_ALHEIA}\nTests:       1 failed, 1 passed, 2 total`, '  ● soma'],
	['pytest com um só teste', `FAILED a.py::t1 - assert <Obj object at 0x01A> ${FALHA_ALHEIA}\n=== 1 failed in 0.02s ===`, `FAILED a.py::t1 - assert <Obj object at 0x02B> ${FALHA_ALHEIA}\n=== 1 failed, 1 passed in 0.07s ===`, 'FAILED a.py::t2 - soma'],
	['gradle', `AgendaTest > ${FALHA_ALHEIA} FAILED`, `AgendaTest > ${FALHA_ALHEIA} FAILED`, 'PasswordTest > entra() FAILED'],
	['gradle com um teste a mais', `AgendaTest > ${FALHA_ALHEIA} FAILED\n2 tests completed, 1 failed`, `AgendaTest > ${FALHA_ALHEIA} FAILED\n3 tests completed, 1 failed`, 'Pass reset > expira() FAILED'],
	['pytest com fixture quebrada', `FAILED a.py::t1 - ${FALHA_ALHEIA}\n1 failed, 1 passed in 0.07s`, `FAILED a.py::t1 - ${FALHA_ALHEIA}\n1 failed, 2 passed in 0.08s`, 'ERROR a.py::t2'],
	['pytest -v', `a.py::${FALHA_ALHEIA} FAILED   [ 50%]`, `a.py::t0 PASSED   [ 33%]\na.py::${FALHA_ALHEIA} FAILED   [ 66%]`, 'a.py::t2 FAILED   [100%]'],
	['go com o processo morto', `--- FAIL: ${FALHA_ALHEIA} (0.00s)\nFAIL\nFAIL\tex\t0.179s`, `--- FAIL: ${FALHA_ALHEIA} (0.00s)\nFAIL\nFAIL\tex\t0.186s`, '2026/12/22 09:53:32 sem config'],
	['go com o tempo esgotado', `--- FAIL: ${FALHA_ALHEIA} (0.00s)`, `--- FAIL: ${FALHA_ALHEIA} (0.01s)`, 'panic: test timed out after 2s'],
	['cargo com o processo morto', `test ${FALHA_ALHEIA} ... FAILED`, `test ${FALHA_ALHEIA} ... FAILED\ntest soma ... ok`, "  process didn't exit successfully: (signal: 6, SIGABRT)"],
	['dotnet', `  Failed ${FALHA_ALHEIA} [5 ms]`, `  Failed ${FALHA_ALHEIA} [< 1 ms]\n  Passed Soma [1 ms]`, '  Failed Soma [1 ms]'],
	['mocha com um grupo novo', `  1 failing\n  1) ${FALHA_ALHEIA}`, `  csv\n    ✔ exporta\n  1 failing\n  1) ${FALHA_ALHEIA}`, '  2) csv exporta'],
	['TAP', `not ok 1 - ${FALHA_ALHEIA}\n  ---\n  duration_ms: 1.2\n  type: 'test'\n  ...`, `ok 1 - exporta\n    ---\n    duration_ms: 0.4\n    type: 'test'\n    ...\nnot ok 2 - ${FALHA_ALHEIA}\n  ---\n  duration_ms: 1.3\n  type: 'test'\n  ...`, 'not ok 3 - soma'],
	['pytest -v com a coleta', `collecting ... collected 1 item\na.py::${FALHA_ALHEIA} FAILED [100%]`, `collecting ... collected 2 items\na.py::t0 PASSED [ 50%]\na.py::${FALHA_ALHEIA} FAILED [100%]`, 'a.py::t2 FAILED [100%]'],
	['cargo com o número da thread', `thread '${FALHA_ALHEIA}' (37256) panicked at src/lib.rs:1:49:`, `thread '${FALHA_ALHEIA}' (14404) panicked at src/lib.rs:1:49:`, "thread 'soma' (14404) panicked at src/lib.rs:9:1:"],
	['uma falha seguida de linha recuada que passou', `✖ ${FALHA_ALHEIA}`, `✖ ${FALHA_ALHEIA}`, 'Soma FAILED\n  ✔ exporta'],
	['um erro com a pilha já conhecida', `✖ ${FALHA_ALHEIA}\n    at roda (a.js:1)`, `✖ ${FALHA_ALHEIA}\n    at roda (a.js:1)`, 'Error: outro\n    at roda (a.js:1)'],
	['pytest -q', `.F\nFAILED a.py::t1 - ${FALHA_ALHEIA} às 10h01`, `..F.\nFAILED a.py::t1 - ${FALHA_ALHEIA} às 10h02`, '.FF'],
	['pytest com endereço de memória', `${FALHA_ALHEIA}\nE  assert <Obj object at 0x0000022525156A10>`, `${FALHA_ALHEIA}\nE  assert <Obj object at 0x0000019A3C0B2F50>`, 'E  assert soma'],
	['unittest', `FAIL: ${FALHA_ALHEIA}\nRan 2 tests in 0.000s\nFAILED (failures=1)`, `FAIL: ${FALHA_ALHEIA}\nRan 3 tests in 0.001s\nFAILED (failures=1)`, 'ERROR: test_soma (a.A.test_soma)'],
	['rspec', `  1) ${FALHA_ALHEIA}\n2 examples, 1 failure`, `  1) ${FALHA_ALHEIA}\n3 examples, 1 failure`, '3 examples, 2 failures'],
	['phpunit', `.F   2 / 2 (100%)\n1) ${FALHA_ALHEIA}\nTests: 2, Assertions: 2, Failures: 1.`, `.F.   3 / 3 (100%)\n1) ${FALHA_ALHEIA}\nTests: 3, Assertions: 3, Failures: 1.`, 'Tests: 3, Assertions: 3, Failures: 2.'],
	['um executor desconhecido', `QUEBROU ${FALHA_ALHEIA}`, `QUEBROU ${FALHA_ALHEIA}`, 'QUEBROU soma'],
	['cargo sem parar na primeira falha', `test ${FALHA_ALHEIA} ... FAILED\nerror: test failed, to rerun pass \`--lib\`\nerror: 1 target failed:`, `test ${FALHA_ALHEIA} ... FAILED\nerror: test failed, to rerun pass \`--lib\`\nerror: 1 target failed:`, 'test soma ... FAILED'],
]) {
	cenario(`com a suíte já vermelha no ${executor}, a mesma falha não impede o commit`, comSaidas(antes, agora).publica(REFACTOR).decisao, 'livre');
	cenario(`com a suíte já vermelha no ${executor}, uma falha nova impede o commit e aparece no motivo`, negadoPor('falha nova')(comSaidas(antes, `${agora}\n${nova}`).publica(REFACTOR)), 'negado');
}

cenario(
	'com a suíte já vermelha, dois testes que só diferem no número são testes diferentes',
	negadoPor('falha nova')(comVermelha(projeto(COM_ACEITE).suite(false, '✖ parcela 1 (1ms)\n✔ parcela 2 (1ms)').edita('src/a.js', '2\n').suite(false, '✔ parcela 1 (1ms)\n✖ parcela 2 (1ms)').roda(FOCADO, true), 'parcela 1').publica(REFACTOR)),
	'negado',
);

for (const [executor, linha] of [['node', (n) => `✖ expira em ${n}s (1.2ms)`], ['jest', (n) => `  ● expira em ${n}s`], ['pytest', (n) => `FAILED a.py::t[foo ${n}] - x`], ['pytest com hexadecimal', (n) => `FAILED a.py::t[0x${n}] - x`], ['pytest com duração no nome', (n) => `FAILED a.py::t[${n}s] - x`], ['jest com duração no nome', (n) => `  ● expira (${n}s)`]]) cenario(
	`com a suíte já vermelha no ${executor}, consertar um caso não esconde a quebra de outro parecido`,
	negadoPor('falha nova')(comSaidas(`✖ ${FALHA_ALHEIA}\n${linha(5)}`, `✖ ${FALHA_ALHEIA}\n${linha(10)}`).publica(REFACTOR)),
	'negado',
);

cenario(
	'com a suíte já vermelha, uma contagem maior de falhas é falha nova',
	negadoPor('falha nova')(comSaidas(`✖ ${FALHA_ALHEIA}\nℹ fail 1`, `✖ ${FALHA_ALHEIA}\nℹ fail 2`).publica(REFACTOR)),
	'negado',
);

cenario(
	'com a suíte já vermelha, uma segunda falha com a mesma linha é falha nova',
	negadoPor('falha nova')(comSaidas(`✖ ${FALHA_ALHEIA} (1ms)`, `✖ ${FALHA_ALHEIA} (1ms)\n✖ ${FALHA_ALHEIA} (2ms)`).publica(REFACTOR)),
	'negado',
);

for (const [caso, linha, motivo] of [
	['cortada', '... [500 characters truncated] ...', 'saída cortada'],
	['que parou na coleta', '!!! Interrupted: 1 error during collection !!!', 'parou na coleta'],
	['que parou na primeira falha', 'error: test failed, to rerun pass `--lib`', 'parou na primeira falha'],
]) cenario(
	`uma suíte vermelha ${caso} não prova que a falha é a mesma`,
	negadoPor(motivo)(comSaidas(`✖ ${FALHA_ALHEIA}\n${linha}`, `✖ ${FALHA_ALHEIA}\n${linha}`).publica(REFACTOR)),
	'negado',
);

cenario(
	'a negação com a suíte vermelha pede a suíte em primeiro plano',
	negadoPor('primeiro plano')(vermelhaDesdeAntes().publica(REFACTOR)),
	'negado',
);

cenario(
	'a suíte já vermelha não vale como o teste vermelho de uma correção',
	negadoPor('falta o teste vermelho')(comVermelha(vermelhaDesdeAntes().roda(FOCADO, true)).avalia().publica('git commit -m "fix: x"')),
	'negado',
);

cenario(
	'a negação com a suíte vermelha diz como provar que a falha já existia',
	negadoPor('suite-vermelha')(vermelhaDesdeAntes().publica(REFACTOR)),
	'negado',
);

for (const p of restos) fs.rmSync(p, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
