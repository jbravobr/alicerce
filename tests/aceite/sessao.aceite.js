// Critérios de aceite da sessão, na linguagem de quem usa o plugin. Cada passo passa por todo hook que o
// hooks.json registra para ele, como o Claude Code faz.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..', '..');
const { hooks } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'hooks', 'hooks.json'), 'utf8'));
const pasta = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-aceite-')));
const projeto = path.join(pasta, 'projeto');
const transcript = path.join(pasta, 'sessao.jsonl');
const log = path.join(projeto, 'decisions.tsv');
fs.mkdirSync(projeto);
spawnSync('git', ['init', '-q'], { cwd: projeto });
fs.writeFileSync(path.join(projeto, 'a.js'), 'x');
fs.writeFileSync(transcript, `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Write', input: { file_path: path.join(projeto, 'a.js'), content: 'x' } }] } })}\n`);

// O que os hooks respondem a um passo da sessão: 'segue', ou a decisão que interrompe.
function passo(evento, dados = {}) {
	const entrada = JSON.stringify({ hook_event_name: evento, session_id: 'sessao-de-aceite', cwd: projeto, transcript_path: transcript, ...dados });
	const doPasso = (hooks[evento] ?? []).filter(({ matcher }) => !matcher || new RegExp(`^(?:${matcher})$`).test(dados.tool_name ?? dados.source));
	const respostas = doPasso.flatMap((g) => g.hooks).map(({ command, args }) => {
		const { stdout, status } = spawnSync(command, args.map((a) => a.replace('${CLAUDE_PLUGIN_ROOT}', RAIZ)), { input: entrada, encoding: 'utf8', cwd: projeto });
		if (status !== 0) return `saiu com ${status}`;
		const saida = stdout.startsWith('{') ? JSON.parse(stdout) : {};
		return saida.decision ?? saida.hookSpecificOutput?.permissionDecision;
	});
	return respostas.find(Boolean) ?? 'segue';
}
const shell = (command) => passo('PreToolUse', { tool_name: 'Bash', tool_input: { command } });

const CRITERIOS = {
	'quem editou o projeto termina o turno sem ser cobrado': ['segue', () => passo('Stop')],
	'um subagente que editou o projeto termina sem ser cobrado': ['segue', () => passo('SubagentStop', { agent_id: 'a1', agent_transcript_path: transcript })],
	'um subagente começa com o modelo que o principal escolheu': ['segue', () => passo('PreToolUse', { tool_name: 'Agent', tool_input: { prompt: 'Ache onde está X', subagent_type: 'Explore', model: 'haiku' } })],
	'começar uma sessão não escreve no log do projeto': ['igual', () => {
		const antes = 'ts\tphase\tdecision\twhy\tevidence\tresult\n2026-01-01T00:00:00Z\tf\td\tw\te\tr\n';
		fs.writeFileSync(log, antes);
		passo('SessionStart', { source: 'startup' });
		return fs.readFileSync(log, 'utf8') === antes ? 'igual' : 'mudou';
	}],
	'descartar trabalho ainda pede confirmação': ['ask', () => shell('git reset --hard')],
	'commit de código sem prova ainda é negado': ['deny', () => {
		spawnSync('git', ['add', 'a.js'], { cwd: projeto });
		return shell('git commit -m "feat: a"');
	}],
};

let falhas = 0;
for (const [criterio, [esperado, verifica]] of Object.entries(CRITERIOS)) {
	const obtido = verifica();
	if (obtido !== esperado) falhas++;
	console.log(`${obtido === esperado ? 'ok  ' : 'FALHA'} ${criterio}: ${obtido}${obtido === esperado ? '' : ` (esperado ${esperado})`}`);
}
fs.rmSync(pasta, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
