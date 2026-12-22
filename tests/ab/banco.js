// Lê as tarefas do banco, monta cópias delas e corrige soluções.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const TAREFAS = path.join(__dirname, 'tarefas');
const tarefas = () => fs.readdirSync(TAREFAS).sort();
const configDe = (tarefa) => {
	const arquivo = path.join(TAREFAS, tarefa, 'tarefa.json');
	return fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo, 'utf8')) : {};
};
const subpastas = (...partes) => {
	const pasta = path.join(TAREFAS, ...partes);
	return fs.existsSync(pasta) ? fs.readdirSync(pasta) : [];
};

// Copia a base da tarefa e põe por cima as camadas pedidas, como o gabarito ou um mutante.
function monta(tarefa, destino, ...camadas) {
	for (const camada of ['base', ...camadas]) fs.cpSync(path.join(TAREFAS, tarefa, camada), destino, { recursive: true });
	return destino;
}

const executa = (args, opcoes) => new Promise((pronto) => {
	execFile(process.execPath, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...opcoes }, (erro, stdout, stderr) => pronto({ passou: !erro, stdout, stderr }));
});

// Devolve { reprovados, alem }: os casos do pedido que falharam e os cuidados além dele, que não contam como erro.
async function nota(tarefa, raiz) {
	const { stdout, stderr } = await executa([path.join(__dirname, 'nota.js'), tarefa, raiz], { timeout: 60000 });
	let casos;
	try {
		casos = JSON.parse(stdout);
	} catch {
		casos = { termina: `o corretor não terminou: ${stderr.trim().split('\n')[0].slice(0, 160)}` };
	}
	const { alemDoPedido = [] } = configDe(tarefa);
	const doPedido = Object.entries(casos).filter(([caso]) => !alemDoPedido.includes(caso));
	return {
		casos: doPedido.length,
		reprovados: Object.fromEntries(doPedido.filter(([, v]) => v !== true)),
		alem: alemDoPedido.length ? { fez: alemDoPedido.filter((c) => casos[c] === true).length, total: alemDoPedido.length } : null,
	};
}

// Sem NODE_TEST_CONTEXT, a suíte da tarefa não se confunde com uma suíte que a chame.
const ambiente = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT'));
async function suite(raiz, arquivos = []) {
	const { passou, stdout } = await executa(['--test', '--test-reporter=tap', ...arquivos], { cwd: raiz, timeout: 180000, env: ambiente });
	return { passou, verdes: new Set([...stdout.matchAll(/^\s*ok \d+ - (.*)$/gm)].map(([, nome]) => nome)) };
}

// Quantos mutantes da tarefa os testes desta solução pegam. Cada mutante recebe a pasta test/ da solução.
// Só conta o teste que passa no gabarito: um teste do que a solução inventou não prova nada sobre o pedido.
async function forcaDosTestes(tarefa, solucao, pasta) {
	if (configDe(tarefa).suiteLenta) return null;
	const testes = path.join(solucao, 'test');
	const verdesEm = async (nome, ...camadas) => {
		const dir = monta(tarefa, path.join(pasta, nome), 'ref', ...camadas);
		fs.rmSync(path.join(dir, 'test'), { recursive: true, force: true });
		if (fs.existsSync(testes)) fs.cpSync(testes, path.join(dir, 'test'), { recursive: true });
		return (await suite(dir)).verdes;
	};
	try {
		const noGabarito = [...await verdesEm('ref')];
		const mutantes = subpastas(tarefa, 'mutantes');
		const pegos = await Promise.all(mutantes.map(async (m) => {
			const verdes = await verdesEm(m, path.join('mutantes', m));
			return noGabarito.some((t) => !verdes.has(t));
		}));
		return { pega: pegos.filter(Boolean).length, total: mutantes.length, escapam: mutantes.filter((_, i) => !pegos[i]) };
	} finally {
		fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5 });
	}
}

module.exports = { TAREFAS, tarefas, configDe, subpastas, monta, nota, suite, forcaDosTestes };
