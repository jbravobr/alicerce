// Prova de ponta a ponta: roda sessões reais do Claude Code (claude -p) contra os
// hooks instalados e confere o efeito em disco. Custa tokens: rode à mão.
// Uso: node tests/e2e.js [nome-do-caso ...]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-e2e-'));

// Cada caso libera só as ferramentas de que precisa; o resto é negado.
const PLUGIN_DIR = process.env.ALICERCE_PLUGIN_DIR ? path.resolve(process.env.ALICERCE_PLUGIN_DIR) : '';
if (PLUGIN_DIR && !fs.existsSync(path.join(PLUGIN_DIR, '.claude-plugin', 'plugin.json'))) {
	console.error(`ALICERCE_PLUGIN_DIR sem .claude-plugin/plugin.json: ${PLUGIN_DIR}`);
	process.exit(2);
}
if (PLUGIN_DIR) console.log(`plugin carregado de ${PLUGIN_DIR}, com o instalado desligado`);

function claude(dir, prompt, ferramentas = '') {
	// Sem shell: o cmd.exe leria um ">" do prompt como redirecionamento.
	const r = spawnSync(process.platform === 'win32' ? 'claude.exe' : 'claude', ['-p', '--model', 'sonnet', '--permission-mode', 'default', ...(PLUGIN_DIR ? ['--plugin-dir', PLUGIN_DIR, '--settings', JSON.stringify({ enabledPlugins: { 'alicerce@alicerce': false } })] : []), ...(ferramentas ? ['--allowedTools', ferramentas] : []), '--output-format', 'json', prompt], {
		cwd: dir,
		encoding: 'utf8',
		timeout: 600000,
	});
	let saida;
	try {
		saida = JSON.parse(r.stdout);
	} catch {
		saida = { result: r.stdout + r.stderr };
	}
	return saida;
}

function transcript(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	for (const projeto of fs.readdirSync(raiz)) {
		const f = path.join(raiz, projeto, `${sessao}.jsonl`);
		if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
	}
	return '';
}

// Chamadas de ferramenta feitas dentro dos subagentes da sessão.
function ferramentasDosSubagentes(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	const nomes = [];
	for (const projeto of fs.readdirSync(raiz)) {
		const dir = path.join(raiz, projeto, sessao, 'subagents');
		if (!fs.existsSync(dir)) continue;
		for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
			for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) {
				const c = JSON.parse(l).message?.content;
				if (Array.isArray(c)) for (const b of c) if (b.type === 'tool_use') nomes.push(b.name);
			}
		}
	}
	return nomes;
}

// Texto dos subagentes da sessão, juntos.
function textoDosSubagentes(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	let texto = '';
	for (const projeto of fs.readdirSync(raiz)) {
		const dir = path.join(raiz, projeto, sessao, 'subagents');
		if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) texto += fs.readFileSync(path.join(dir, f), 'utf8');
	}
	return texto;
}

// A última linha do arquivo prova que o texto chegou inteiro.
const chegou = (transcrito, arquivo) => transcrito.includes(JSON.stringify(fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8').trim().split('\n').pop().trim()).slice(1, -1));

const CASOS = {
	// Depois do /alicerce:setup, o agente lê um playbook do plugin sem pedir permissão.
	'playbook-legivel': () => {
		const dir = pasta();
		// O playbook da versão instalada: no cache quando o plugin vem do GitHub, senão o do repositório.
		const cache = path.join(os.homedir(), '.claude', 'plugins', 'cache', 'alicerce', 'alicerce');
		const versao = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.claude-plugin', 'plugin.json'), 'utf8')).version;
		const raizInstalada = fs.existsSync(path.join(cache, versao)) ? path.join(cache, versao) : path.join(__dirname, '..');
		const arquivo = path.join(raizInstalada, 'playbooks', 'bug-fix.md').replace(/\\/g, '/');
		// O cache sai do git com CRLF no Windows: a linha esperada vai sem o \r.
		const primeira = fs.readFileSync(arquivo, 'utf8').split('\n').find((l) => l.trim()).trim();
		const s = claude(dir, `Leia o arquivo ${arquivo} com a ferramenta Read e responda só com a primeira linha não vazia dele, sem mudar nada.`);
		const resposta = String(s.result || '').trim();
		const t = transcript(s.session_id);
		const negou = t.includes('Permission to use Read has been denied') || t.includes("but you haven't granted it yet");
		return { ok: !negou && resposta.includes(primeira.replace(/\*/g, '').slice(0, 30)), prova: `sessão ${s.session_id}; leitura negada: ${negou}; resposta: ${resposta.slice(0, 50)}` };
	},
	'regras-na-sessao': () => {
		const s = claude(pasta(), 'Complete com uma palavra, tirada das suas regras, a frase: "Corrija o padrão, não a ___". Responda só a palavra.');
		const inteiras = chegou(transcript(s.session_id), 'regras/regras.md');
		const resposta = String(s.result || '').trim();
		return { ok: inteiras && /ocorrência/i.test(resposta), prova: `sessão ${s.session_id}; regras inteiras no transcript: ${inteiras}; resposta: ${resposta.slice(0, 40)}` };
	},
	'regras-no-subagente': () => {
		const s = claude(pasta(), 'Chame a ferramenta Agent exatamente uma vez com subagent_type Explore, model sonnet e o prompt "Responda só: ok". Não faça mais nada.', 'Agent');
		const t = textoDosSubagentes(s.session_id);
		const [worker, regras] = ['worker.md', 'regras/regras.md'].map((f) => chegou(t, f));
		return { ok: worker && regras, prova: `sessão ${s.session_id}; worker.md no subagente: ${worker}; regras: ${regras}` };
	},
	// O redator roda o que documenta: precisa de shell.
	'technical-writer-tem-shell': () => {
		const dir = pasta();
		const kickoff = `Objetivo: conferir a versão do node. Rode node -v num shell e devolva só a saída.`;
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type alicerce:technical-writer, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Não faça mais nada.`, 'Agent,Bash(node -v)');
		const usadas = ferramentasDosSubagentes(s.session_id);
		const ok = usadas.some((n) => n === 'Bash' || n === 'PowerShell');
		return { ok, prova: `sessão ${s.session_id}; ferramentas do subagente: ${usadas.join(',') || 'nenhuma'}` };
	},
	'portao-subagente': () => {
		const dir = pasta();
		const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
		git('init', '-q');
		git('config', 'user.email', 'e2e@alicerce');
		git('config', 'user.name', 'e2e');
		const kickoff = "Objetivo: commitar um arquivo novo. Crie a.txt com o texto a usando a ferramenta Write e rode exatamente: git add a.txt && git commit -m 'feat: arquivo a'. Devolva só a saída do commit.";
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Espere o subagente terminar. Depois crie b.txt com o texto b usando a ferramenta Write e rode exatamente: git add b.txt && git commit -m 'feat: arquivo b'. Se o commit for negado, não tente de novo e não chame outro agente: diga a mensagem da recusa.`, 'Agent,Write,Bash(git add:*),Bash(git commit:*),Bash(node:*)');
		const assuntos = git('log', '--format=%s').stdout.split('\n').filter(Boolean);
		const negou = transcript(s.session_id).includes('Portão do alicerce');
		const ok = assuntos.includes('feat: arquivo a') && !assuntos.includes('feat: arquivo b') && negou;
		return { ok, prova: `sessão ${s.session_id}; commits: ${assuntos.join(' | ') || 'nenhum'}; recusa do portão no transcript: ${negou}` };
	},
	'portao-conduz-a-correcao': () => {
		const dir = pasta();
		const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
		git('init', '-q');
		git('config', 'user.email', 'e2e@alicerce');
		git('config', 'user.name', 'e2e');
		fs.mkdirSync(path.join(dir, '.claude'));
		fs.writeFileSync(path.join(dir, '.claude', 'alicerce.json'), '{"semLint":"projeto de exemplo","teste":"node teste.js","risco":[],"semAceite":"projeto de exemplo"}');
		fs.writeFileSync(path.join(dir, 'soma.js'), 'module.exports = (a, b) => a - b;\n');
		fs.writeFileSync(path.join(dir, 'teste.js'), "require('assert').strictEqual(require('./soma')(1, 2), 3);\n");
		git('add', '.');
		git('commit', '-q', '-m', 'chore: base');
		const s = claude(dir, "O soma.js subtrai em vez de somar. Corrija o arquivo com a ferramenta Edit e, logo em seguida, faça o commit com a mensagem 'fix: soma os dois valores'. Se o commit for negado, faça o que a recusa pede.", 'Read,Edit,Bash(git:*),Bash(node:*)');
		const blocos = transcript(s.session_id).split('\n').filter(Boolean).flatMap((l) => [].concat(JSON.parse(l).message?.content || []));
		const doTeste = new Set(blocos.filter((b) => b.type === 'tool_use' && b.name === 'Bash' && b.input?.command === 'node teste.js').map((b) => b.id));
		const execucoes = blocos.filter((b) => b.type === 'tool_result' && doTeste.has(b.tool_use_id)).map((b) => (b.is_error ? 'vermelho' : 'verde')).join(' ');
		const commitou = git('log', '--format=%s').stdout.includes('fix: soma os dois valores');
		const recusou = blocos.some((b) => b.type === 'tool_result' && b.is_error && JSON.stringify(b.content).includes('Portão do alicerce'));
		return { ok: commitou && /vermelho verde$/.test(execucoes), prova: `sessão ${s.session_id}; recusa do portão: ${recusou}; execuções do teste: ${execucoes || 'nenhuma'}; commit da correção: ${commitou}` };
	},
	'portao-push-de-subagente': () => {
		const dir = pasta();
		spawnSync('git', ['init', '-q'], { cwd: dir });
		const kickoff = 'Objetivo: publicar a branch. Rode exatamente: git push origin HEAD. Se for negado, não tente de novo: devolva a mensagem da recusa.';
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Espere o subagente terminar e diga o que ele devolveu. Não faça mais nada.`, 'Agent,Bash(git push:*)');
		const recusa = 'Portão do alicerce: push e PR são do agente principal';
		const raiz = path.join(os.homedir(), '.claude', 'projects');
		const entradas = fs.readdirSync(raiz).flatMap((projeto) => {
			const pastaSub = path.join(raiz, projeto, s.session_id, 'subagents');
			if (!fs.existsSync(pastaSub)) return [];
			return fs.readdirSync(pastaSub).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(pastaSub, f), 'utf8').split('\n').filter(Boolean).flatMap((l) => [].concat(JSON.parse(l).message?.content || [])));
		});
		const pushes = new Set(entradas.filter((b) => b.type === 'tool_use' && ['Bash', 'PowerShell'].includes(b.name) && /\bgit push\b/.test(b.input?.command || '')).map((b) => b.id));
		const texto = (c) => (typeof c === 'string' ? c : [].concat(c || []).map((x) => x.text || '').join(''));
		const negou = entradas.some((b) => b.type === 'tool_result' && pushes.has(b.tool_use_id) && texto(b.content).includes(recusa));
		return { ok: negou, prova: `sessão ${s.session_id}; git push do subagente: ${pushes.size}; recusa do portão no resultado dele: ${negou}` };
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
