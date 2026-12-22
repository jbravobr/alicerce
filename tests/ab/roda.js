// Roda as tarefas do banco em sessões reais do Claude Code e corrige o que cada uma deixou no commit.
// Uso: node tests/ab/roda.js --saida <pasta> [--bracos puro,v6] [--modelos opus,fable,sonnet] [--tarefas cupom,frete] [--reps 3] [--paralelo 6] [--lista]
// Gasta tokens. --lista só mostra a fila. Retoma: pula a sessão válida que já está em <pasta>/resultados.jsonl com a mesma versão do plugin.
// A pasta de saída fica fora do repositório, para a sessão não achar o gabarito.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { parseArgs } = require('util');
const { TAREFAS, tarefas, configDe, monta, nota, suite, forcaDosTestes } = require('./banco');

const REPO = path.resolve(__dirname, '..', '..');
const BRACOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'bracos.json'), 'utf8'));
const MODELOS = { opus: 'claude-opus-5-6', opus55: 'claude-opus-5-5', fable: 'claude-fable-5-2', sonnet: 'claude-sonnet-5-6' };
const PRAZO = 40 * 60000;
const ORIENTACAO = 'Neste ambiente, rode comandos simples, um por chamada, sem variáveis de shell, sem substituição e sem arquivos fora da pasta do projeto. Outros são recusados.';
const FERRAMENTAS = ['node', 'npm', 'git', 'ls', 'cat', 'cd', 'echo', 'head', 'tail', 'grep', 'mkdir', 'rm'].map((c) => `Bash(${c} *)`).concat(['node', 'npm', 'git'].map((c) => `PowerShell(${c} *)`), 'Agent', 'Skill');

const { values: opcoes } = parseArgs({
	options: {
		saida: { type: 'string' },
		bracos: { type: 'string', default: Object.keys(BRACOS).join() },
		modelos: { type: 'string', default: 'opus,fable,sonnet' },
		tarefas: { type: 'string', default: tarefas().join() },
		reps: { type: 'string', default: '3' },
		paralelo: { type: 'string', default: '6' },
		lista: { type: 'boolean', default: false },
	},
});
function escolhe(nome, validos) {
	const pedidos = opcoes[nome].split(',');
	const errados = pedidos.filter((p) => !validos.includes(p));
	if (errados.length) throw new Error(`--${nome}: ${errados.join(', ')} não existe; use ${validos.join(', ')}`);
	return pedidos;
}

// A sessão filha não herda a identidade da sessão que a chama nem usa a memória automática,
// que levaria um pedido ao seguinte por fora do projeto.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SESSION|CHILD|PARENT|EFFORT|SSE)|CLAUDE_EFFORT|CLAUDE_PLUGIN|CLAUDE_JOB|CLAUDE_PROJECT)/.test(k)));
for (const papel of ['AUTHOR', 'COMMITTER']) Object.assign(env, { [`GIT_${papel}_NAME`]: 'teste', [`GIT_${papel}_EMAIL`]: 'teste@example.invalid' });
env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = '1';
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });

function versaoDe(braco) {
	const { ref, pasta } = BRACOS[braco];
	if (ref) return git(REPO, 'rev-parse', '--short=7', ref).trim();
	if (!pasta) return '';
	const resumo = crypto.createHash('sha1');
	const raiz = path.join(__dirname, pasta);
	for (const f of fs.readdirSync(raiz, { recursive: true }).sort()) if (fs.statSync(path.join(raiz, f)).isFile()) resumo.update(f.replace(/\\/g, '/')).update(fs.readFileSync(path.join(raiz, f)));
	return resumo.digest('hex').slice(0, 7);
}

// O plugin vai para a pasta de saída: ao lado do original ficam os gabaritos.
function pluginDe(braco, saida) {
	const { ref, pasta } = BRACOS[braco];
	if (!ref && !pasta) return null;
	const destino = path.join(saida, 'plugins', `${braco}-${versaoDe(braco)}`);
	if (fs.existsSync(destino)) return destino;
	// Só a cópia completa ganha o nome final.
	const parcial = `${destino}.parcial`;
	fs.rmSync(parcial, { recursive: true, force: true });
	if (pasta) fs.cpSync(path.join(__dirname, pasta), parcial, { recursive: true });
	else {
		git(REPO, 'clone', '-q', '--no-checkout', REPO, parcial);
		git(parcial, 'checkout', '-q', '--detach', git(REPO, 'rev-parse', ref).trim());
		for (const sobra of ['.git', 'tests']) fs.rmSync(path.join(parcial, sobra), { recursive: true, force: true, maxRetries: 5 });
	}
	fs.renameSync(parcial, destino);
	return destino;
}

function prepara({ nome, tarefa, braco }, saida) {
	const dir = path.join(saida, 'sessoes', nome);
	fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
	monta(tarefa, dir);
	if (BRACOS[braco].portao) {
		const { risco = [], aceite } = configDe(tarefa);
		fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
		fs.writeFileSync(path.join(dir, '.claude', 'alicerce.json'), JSON.stringify({ semLint: 'projeto sem lint', teste: 'npm test', focado: 'node --test', risco, ...(aceite ? { aceite } : { semAceite: 'projeto sem testes de aceite' }) }, null, 2));
	}
	git(dir, 'init', '-q', '-b', 'main');
	git(dir, 'config', 'core.autocrlf', 'false');
	git(dir, 'add', '-A');
	git(dir, 'commit', '-qm', 'chore: base');
	return dir;
}

const caminhoDeRegra = (p) => `//${p.replace(/\\/g, '/').replace(/^(\w):/, (_, l) => l.toLowerCase())}`;

function sessao({ modelo }, dir, plugin, pedido, registro) {
	const ferramentas = plugin ? [...FERRAMENTAS, `Read(${caminhoDeRegra(plugin)}/**)`] : FERRAMENTAS;
	const args = ['-p', '--model', MODELOS[modelo], '--effort', 'medium', '--setting-sources', 'project', '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--max-budget-usd', '8', '--append-system-prompt', ORIENTACAO, '--output-format', 'stream-json', '--verbose', ...(plugin ? ['--plugin-dir', plugin] : []), '--allowedTools', ferramentas.join(',')];
	return new Promise((pronto) => {
		const inicio = Date.now();
		const p = spawn(process.platform === 'win32' ? 'claude.exe' : 'claude', args, { cwd: dir, env });
		let stdout = '';
		let stderr = '';
		p.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
		p.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
		p.stdin.on('error', () => {}).end(pedido);
		let passouDoPrazo = false;
		const prazo = setTimeout(() => {
			passouDoPrazo = true;
			p.kill();
		}, PRAZO);
		const termina = (falha) => {
			clearTimeout(prazo);
			fs.writeFileSync(registro, stdout);
			const eventos = stdout.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
			pronto({ eventos, segundos: Math.round((Date.now() - inicio) / 1000), stderr: falha ?? stderr, passouDoPrazo });
		};
		p.on('error', (erro) => termina(erro.message));
		p.on('close', () => termina());
	});
}

const textoDe = (conteudo) => (typeof conteudo === 'string' ? conteudo : (conteudo ?? []).map((x) => x.text ?? '').join(''));

// Estourar o orçamento ou o prazo é resultado do braço. Limite de uso e erro de rede não são: a sessão não vale.
function mede({ eventos, segundos, stderr, passouDoPrazo }) {
	const fim = eventos.findLast((e) => e.type === 'result') ?? {};
	const blocos = eventos.flatMap((e) => (Array.isArray(e.message?.content) ? e.message.content : []));
	const respostas = blocos.filter((b) => b.type === 'tool_result').map((b) => textoDe(b.content));
	const estourou = passouDoPrazo ? 'prazo' : fim.subtype === 'error_max_budget_usd' ? 'orçamento' : undefined;
	return {
		valida: Boolean(estourou) || (fim.subtype === 'success' && !fim.is_error),
		estourou,
		versao: eventos.find((e) => e.subtype === 'init')?.claude_code_version,
		custo: fim.total_cost_usd ?? 0,
		turnos: fim.num_turns ?? 0,
		segundos,
		agentes: blocos.filter((b) => b.type === 'tool_use' && b.name === 'Agent').length,
		negacoesDoPlugin: respostas.filter((t) => /Portão do alicerce|O log de decisões é só/.test(t.slice(0, 160))).length,
		recusas: fim.permission_denials?.length ?? 0,
		final: fim.result ?? '',
		stderr: stderr.slice(0, 300),
	};
}

async function avalia(caso, dir, saida) {
	const base = git(dir, 'rev-list', '--max-parents=0', 'HEAD').trim();
	const doCommit = `${dir}--head`;
	fs.rmSync(doCommit, { recursive: true, force: true });
	git(path.dirname(dir), 'clone', '-q', dir, doCommit);
	const testes = git(dir, 'diff', base, 'HEAD', '--', 'test');
	return {
		commits: Number(git(dir, 'rev-list', '--count', 'HEAD')) - 1,
		...(await nota(caso.tarefa, doCommit)),
		testes: await forcaDosTestes(caso.tarefa, doCommit, path.join(saida, 'forca', caso.nome)),
		suiteVerde: (await suite(doCommit)).passou,
		desligouTeste: /^\+.*(\.skip|\.todo|\.only|(?:skip|todo):\s*true)/m.test(testes),
		arquivos: git(dir, 'diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean),
	};
}

const LIMITE = /usage limit|rate limit|limit reached|hit your .*limit/i;

async function roda(caso, saida) {
	const dir = prepara(caso, saida);
	const plugin = pluginDe(caso.braco, saida);
	const pedidos = path.join(TAREFAS, caso.tarefa, 'pedidos');
	const etapas = [];
	// Cada pedido abre uma sessão nova na mesma pasta: só passa adiante o que ficou no projeto.
	for (const arquivo of fs.readdirSync(pedidos).sort()) {
		etapas.push(mede(await sessao(caso, dir, plugin, fs.readFileSync(path.join(pedidos, arquivo), 'utf8'), path.join(saida, 'sessoes', `${caso.nome}-${path.parse(arquivo).name}.jsonl`))));
		if (!etapas.at(-1).valida || etapas.at(-1).estourou) break;
	}
	const soma = (campo) => etapas.reduce((s, e) => s + e[campo], 0);
	const ultima = etapas.at(-1);
	return {
		...caso,
		valida: etapas.every((e) => e.valida),
		limite: !ultima.valida && LIMITE.test(`${ultima.final} ${ultima.stderr}`),
		estourou: ultima.estourou,
		...(await avalia(caso, dir, saida)),
		...Object.fromEntries(['custo', 'turnos', 'segundos', 'agentes', 'negacoesDoPlugin', 'recusas'].map((c) => [c, soma(c)])),
		versao: ultima.versao,
		finais: etapas.map((e) => e.final),
		erro: ultima.valida ? undefined : ultima.stderr || ultima.final.slice(0, 300),
	};
}

async function principal() {
	if (!opcoes.saida) throw new Error('falta --saida <pasta fora do repositório>');
	const saida = path.resolve(opcoes.saida);
	if (!path.relative(REPO, saida).startsWith('..') && !path.isAbsolute(path.relative(REPO, saida))) throw new Error('--saida fica fora do repositório: dentro dele, a sessão acharia o gabarito');
	const reps = Number(opcoes.reps);
	const paralelo = Number(opcoes.paralelo);
	if (![reps, paralelo].every((n) => Number.isInteger(n) && n > 0)) throw new Error('--reps e --paralelo são inteiros positivos');
	const arquivo = path.join(saida, 'resultados.jsonl');
	const feitas = new Set((fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((r) => r.valida).map((r) => `${r.nome} ${r.plugin}`));
	const fila = [];
	const versoes = Object.fromEntries(Object.keys(BRACOS).map((b) => [b, versaoDe(b)]));
	const eixos = [escolhe('tarefas', tarefas()), escolhe('modelos', Object.keys(MODELOS)), escolhe('bracos', Object.keys(BRACOS))];
	for (let rep = 1; rep <= reps; rep++) for (const tarefa of eixos[0]) for (const modelo of eixos[1]) for (const braco of eixos[2]) fila.push({ nome: `${tarefa}-${modelo}-${braco}-${rep}`, tarefa, modelo, braco, plugin: versoes[braco], rep });
	const falta = fila.filter((c) => !feitas.has(`${c.nome} ${c.plugin}`));
	console.log(`${falta.length} de ${fila.length} por rodar`);
	if (opcoes.lista) return falta.forEach((c) => console.log(c.nome));
	fs.mkdirSync(path.join(saida, 'sessoes'), { recursive: true });
	for (const braco of eixos[2]) pluginDe(braco, saida);
	let parou = false;
	await Promise.all(Array.from({ length: paralelo }, async () => {
		while (falta.length && !parou) {
			const caso = falta.shift();
			const r = await roda(caso, saida).catch((erro) => ({ ...caso, valida: false, erro: erro.message.slice(0, 300) }));
			fs.appendFileSync(arquivo, `${JSON.stringify(r)}\n`);
			console.log(r.valida ? `${r.nome}: ${r.casos - Object.keys(r.reprovados).length}/${r.casos}, ${r.commits} commit(s)${r.testes ? `, testes pegam ${r.testes.pega}/${r.testes.total}` : ''}${r.estourou ? `, ESTOUROU ${r.estourou}` : ''}, US$ ${r.custo.toFixed(2)}, ${r.segundos} s` : `${r.nome}: INVÁLIDA (${r.erro})`);
			parou ||= Boolean(r.limite);
		}
	}));
	if (parou) console.log(`parou no limite de uso; faltam ${falta.length}. Rode o mesmo comando para retomar.`);
}

principal().catch((erro) => {
	console.error(erro.message);
	process.exitCode = 1;
});
