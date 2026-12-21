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
	const passos = {
		edita(arquivo, texto) {
			grava(arquivo, texto);
			usa('Edit', { file_path: path.join(raiz, arquivo), old_string: 'x', new_string: 'y' });
			git('add', arquivo);
			return passos;
		},
		roda(comando, passou) {
			usa('Bash', { command: comando }, passou ? 'ok' : 'Exit code 1\n1 falha', !passou);
			return passos;
		},
		suiteVerde: () => passos.roda('npm test', true),
		registra(fase, resultado, motivo) {
			usa('Bash', { command: `node ${LOG_JS} decisions.tsv ${fase} "avaliei" "${motivo}" "-" "${resultado}"` }, '');
			return passos;
		},
		avalia: () => passos.registra('propriedade', 'não vale', 'só texto').registra('mutacao', 'não vale', 'só texto'),
		publica(comando) {
			const transcript = `${raiz}.jsonl`;
			const oi = { type: 'user', timestamp: '2026-03-01T00:00:00.000Z', message: { role: 'user', content: 'oi' } };
			fs.writeFileSync(transcript, [oi, ...linhas].map((l) => JSON.stringify(l)).join('\n') + '\n');
			const entrada = { session_id: 's', transcript_path: transcript, cwd: raiz, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando } };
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

for (const p of restos) fs.rmSync(p, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
