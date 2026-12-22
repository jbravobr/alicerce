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
		suiteVerde: () =>passos.roda('npm test', true),
		registra(fase, resultado, motivo) {
			usa('Bash', { command: `node ${LOG_JS} decisions.tsv ${fase} "avaliei" "${motivo}" "-" "${resultado}"` }, '');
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

const naRede = projeto(COM_ACEITE).edita('src/a.js', '2\n').editaFora('\\\\192.0.2.7\\share\\x.md');
const inicio = Date.now();
const decisaoNaRede = semVerde(naRede.publica('git commit -m "chore: x"'));
cenario('um arquivo num servidor de rede fora do ar não atrasa o portão', `${decisaoNaRede} ${Date.now() - inicio < 10000 ? 'a tempo' : 'tarde'}`, 'negado a tempo');

for (const p of restos) fs.rmSync(p, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
