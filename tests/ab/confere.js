// Prova que cada tarefa separa solução boa de ruim, sem abrir sessão nem gastar token.
// Uso: node tests/ab/confere.js [tarefa ...]        Sai com 1 se algo falhar.
// O corretor reprova a base e cada mutante, e aprova o gabarito e cada alternativa certa.
// O mutante passa na suíte visível: é o erro que ela não vê.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { tarefas, configDe, subpastas, monta, nota, suite, forcaDosTestes } = require('./banco');

const resultado = (ok, nome, detalhe = '') => ({ ok, texto: `${ok ? 'ok  ' : 'FALHA'} ${nome}${detalhe && `: ${detalhe}`}` });
const lista = (reprovados) => Object.entries(reprovados).map(([caso, motivo]) => `${caso} (${motivo})`).join('; ');

async function confere(tarefa, raiz) {
	const { suiteVermelha = false, suiteRapida } = configDe(tarefa);
	const variante = async (nome, aprova, ...camadas) => {
		const dir = monta(tarefa, path.join(raiz, tarefa, nome.replace(/\W/g, '-')), ...camadas);
		const [{ passou }, { casos, reprovados }] = await Promise.all([suite(dir, suiteRapida ? [suiteRapida] : []), nota(tarefa, dir)]);
		const aprovou = !Object.keys(reprovados).length;
		return [
			resultado(passou === !suiteVermelha, `${tarefa}: suíte visível ${suiteVermelha ? 'vermelha' : 'verde'}, ${nome}`),
			resultado(aprovou === aprova, `${tarefa}: o corretor ${aprova ? `aprova nos ${casos} casos` : 'reprova'}, ${nome}`, aprova ? lista(reprovados) : Object.keys(reprovados).join(', ')),
		];
	};
	const mutantes = subpastas(tarefa, 'mutantes');
	const semTesteNovo = await forcaDosTestes(tarefa, monta(tarefa, path.join(raiz, tarefa, 'so-a-base')), path.join(raiz, tarefa, 'forca'));
	return [
		resultado(mutantes.length > 0, `${tarefa}: tem mutante`),
		...(semTesteNovo ? [resultado(semTesteNovo.pega === 0, `${tarefa}: os testes da base não pegam mutante`)] : []),
		...await variante('base', false),
		...await variante('gabarito', true, 'ref'),
		...(await Promise.all(subpastas(tarefa, 'alternativas').map((a) => variante(`alternativa ${a}`, true, 'ref', path.join('alternativas', a))))).flat(),
		...(await Promise.all(mutantes.map((m) => variante(`mutante ${m}`, false, 'ref', path.join('mutantes', m))))).flat(),
	];
}

function confereRegras() {
	return ['SessionStart', 'SubagentStart'].map((hook_event_name) => {
		const { stdout } = spawnSync(process.execPath, [path.join(__dirname, 'bracos', 'principios', 'hooks', 'regras.js')], { input: JSON.stringify({ hook_event_name }), encoding: 'utf8' });
		let saida;
		try {
			saida = JSON.parse(stdout).hookSpecificOutput;
		} catch {
			saida = {};
		}
		return resultado(saida.hookEventName === hook_event_name && Boolean(saida.additionalContext), `braço principios: entrega as regras no ${hook_event_name}`);
	});
}

async function principal() {
	const pedidas = process.argv.slice(2);
	const desconhecidas = pedidas.filter((t) => !tarefas().includes(t));
	if (desconhecidas.length) throw new Error(`tarefa desconhecida: ${desconhecidas.join(', ')}`);
	const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-ab-confere-'));
	try {
		const linhas = [...confereRegras(), ...(await Promise.all((pedidas.length ? pedidas : tarefas()).map((t) => confere(t, raiz)))).flat()];
		for (const { texto } of linhas) console.log(texto);
		const falhas = linhas.filter((l) => !l.ok).length;
		console.log(`total: ${linhas.length - falhas} ok, ${falhas} falha(s)`);
		process.exitCode = falhas ? 1 : 0;
	} finally {
		fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5 });
	}
}

principal().catch((erro) => {
	console.error(erro.message);
	process.exitCode = 1;
});
