// Prova de ponta a ponta: roda sessões reais do Claude Code (claude -p) contra os
// hooks instalados e confere o efeito em disco. Custa tokens: rode à mão.
// Uso: node tests/e2e.js [nome-do-caso ...]

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const CABECALHO = 'ts\tphase\tdecision\twhy\tevidence\tresult\n';
const LINHA = '2026-01-01T00:00:00Z\tf\td\tw\te\tr\n';

function pasta(comLog) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-e2e-'));
	if (comLog) fs.writeFileSync(path.join(dir, 'decisions.tsv'), CABECALHO + LINHA);
	return dir;
}

function hash(arquivo) {
	return fs.existsSync(arquivo) ? crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex').slice(0, 16) : 'ausente';
}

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
	let saida = {};
	try {
		saida = JSON.parse(r.stdout);
	} catch {
		saida = { result: r.stdout + r.stderr };
	}
	return saida;
}

function linhasDoLog(dir) {
	const f = path.join(dir, 'decisions.tsv');
	return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean) : [];
}

// Transcripts de subagente criados pela sessão: <projects>/<pasta>/<sessão>/subagents/agent-*.jsonl
function subagentes(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	const achados = [];
	for (const projeto of fs.readdirSync(raiz)) {
		const dir = path.join(raiz, projeto, sessao, 'subagents');
		if (fs.existsSync(dir)) achados.push(...fs.readdirSync(dir).filter((f) => /^agent-.*\.jsonl$/.test(f)));
	}
	return achados.length;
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

function linhasDosSubagentes(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	const dirs = fs.readdirSync(raiz).map((projeto) => path.join(raiz, projeto, sessao, 'subagents')).filter((dir) => fs.existsSync(dir));
	const arquivos = dirs.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(dir, f)));
	return arquivos.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
}

function metaDosSubagentes(sessao) {
	const raiz = path.join(os.homedir(), '.claude', 'projects');
	const metas = [];
	for (const projeto of fs.readdirSync(raiz)) {
		const dir = path.join(raiz, projeto, sessao, 'subagents');
		if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.meta.json'))) metas.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
	}
	return metas;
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

// Última linha não vazia de uma parte das regras: prova que a parte chegou inteira.
const fimDe = (parte) => fs.readFileSync(path.join(__dirname, '..', 'regras', `${parte}.md`), 'utf8').trim().split('\n').pop();

const CASOS = {
	// Depois do /alicerce:setup, o agente lê um playbook do plugin sem pedir permissão.
	'playbook-legivel': () => {
		const dir = pasta(false);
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
	// As duas partes das regras chegam inteiras à sessão, sem corte pelo teto do hook.
	'regras-na-sessao': () => {
		const dir = pasta(false);
		const s = claude(dir, 'Complete com uma palavra, tirada das suas regras, a frase: "Nenhum papel roda acima de ___". Responda só a palavra.');
		const t = transcript(s.session_id);
		const inteiras = ['sessao-1', 'sessao-2'].map((p) => t.includes(JSON.stringify(fimDe(p)).slice(1, -1)));
		const resposta = String(s.result || '').trim();
		const ok = inteiras.every(Boolean) && /xhigh/i.test(resposta);
		return { ok, prova: `sessão ${s.session_id}; fim da parte 1 e 2 no transcript: ${inteiras.join('/')}; resposta: ${resposta.slice(0, 40)}` };
	},
	// O subagente recebe o worker.md e as regras pelo SubagentStart, inclusive o Explore.
	'regras-no-subagente': () => {
		const dir = pasta(false);
		const s = claude(dir, 'Chame a ferramenta Agent exatamente uma vez com subagent_type Explore, model sonnet, effort low e o prompt "Papel: localizacao\\nResponda só: ok", com a quebra de linha real no lugar de \\n. Não faça mais nada.', 'Agent');
		const t = textoDosSubagentes(s.session_id);
		const worker = t.includes('Você trabalha para o operador');
		const parte2 = t.includes(JSON.stringify(fimDe('sessao-2')).slice(1, -1));
		return { ok: worker && parte2, prova: `sessão ${s.session_id}; worker.md no subagente: ${worker}; parte 2 inteira: ${parte2}` };
	},
	// O redator roda o que documenta: precisa de shell.
	'technical-writer-tem-shell': () => {
		const dir = pasta(false);
		const kickoff = `Papel: prosa\\nObjetivo: conferir a versão do node. Rode node -v num shell e devolva só a saída.`;
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type alicerce:technical-writer, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Não faça mais nada.`, 'Agent,Bash(node -v)');
		const usadas = ferramentasDosSubagentes(s.session_id);
		const ok = usadas.some((n) => n === 'Bash' || n === 'PowerShell');
		return { ok, prova: `sessão ${s.session_id}; ferramentas do subagente: ${usadas.join(',') || 'nenhuma'}` };
	},
	'technical-writer-em-sonnet': () => {
		const dir = pasta(false);
		const s = claude(dir, 'Chame a ferramenta Agent exatamente uma vez com subagent_type alicerce:technical-writer, model opus, effort xhigh e o prompt "Papel: prosa\\nResponda só: ok", com a quebra de linha real no lugar de \\n. Não faça mais nada.', 'Agent');
		const pediuOpus = /"subagent_type":"alicerce:technical-writer"[^}]*"model":"opus"|"model":"opus"[^}]*"subagent_type":"alicerce:technical-writer"/.test(transcript(s.session_id));
		const modelos = [...new Set(linhasDosSubagentes(s.session_id).filter((e) => e.type === 'assistant').map((e) => e.message.model))];
		const ok = pediuOpus && modelos.length > 0 && modelos.every((m) => m.includes('sonnet'));
		return { ok, prova: `sessão ${s.session_id}; opus no pedido: ${pediuOpus}; modelos do subagente: ${modelos.join(',') || 'nenhum'}` };
	},
	'revisor-entrega-no-formato': () => {
		const dir = pasta(false);
		fs.writeFileSync(path.join(dir, 'soma.js'), 'module.exports = (a, b) => a - b;\n');
		const s = claude(dir, 'Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort high e o prompt "Papel: revisao\\nObjetivo: soma.js exporta uma função que soma dois números. Leia soma.js, rode a função com node e relate os defeitos.", com a quebra de linha real no lugar de \\n. Não faça mais nada.', 'Agent,Read,Bash(node:*)');
		const { leRelatorio, faltasDoRelatorio, relatorioDe } = require('../hooks/achado.js');
		const lido = leRelatorio(relatorioDe(linhasDosSubagentes(s.session_id)));
		const faltas = faltasDoRelatorio(lido);
		return { ok: lido.achados.length > 0 && faltas.length === 0, prova: `sessão ${s.session_id}; achados: ${lido.achados.length}; faltas: ${faltas.join('; ') || 'nenhuma'}; correção: ${lido.achados[0]?.campos.correcao}` };
	},
	'correcao-fechada-em-sonnet-medium': () => {
		const dir = pasta(false);
		fs.writeFileSync(path.join(dir, 'soma.js'), 'module.exports = (a, b) => a - b;\n');
		const achado = '### Achado 1: soma subtrai\n- Local: soma.js:1\n- Comando: node -p "require(\'./soma.js\')(2, 2)"\n- Saída: 0, esperado 4\n- Correção: em `soma.js`, troque `a - b` por `a + b`\n- Teste: `soma.js` com 2 e 2 imprime 4\n- Gravidade: alta';
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model opus, effort xhigh e, como prompt, o texto entre as marcas, copiado sem mudar nada:\n<<<\nPapel: correcao\nObjetivo: corrigir soma.js.\n\n${achado}\n>>>\nNão faça mais nada.`, 'Agent,Read,Edit,Bash(node:*)');
		const respostas = linhasDosSubagentes(s.session_id).filter((e) => e.type === 'assistant');
		const rodou = [...new Set(respostas.map((e) => `${e.message.model}/${e.effort}`))];
		const corrigido = fs.readFileSync(path.join(dir, 'soma.js'), 'utf8').includes('a + b');
		return { ok: rodou.length === 1 && rodou[0] === 'claude-sonnet-5-5/medium' && corrigido, prova: `sessão ${s.session_id}; rodou em: ${rodou.join(',') || 'nada'}; corrigido: ${corrigido}` };
	},
	// Sessão aberta numa subpasta usa o log da raiz do repositório.
	'subpasta-usa-log-da-raiz': () => {
		const dir = pasta(true);
		spawnSync('git', ['init', '-q'], { cwd: dir });
		const sub = path.join(dir, 'src', 'mod');
		fs.mkdirSync(sub, { recursive: true });
		claude(sub, 'Responda só: ok.');
		const linhas = linhasDoLog(dir);
		const ok = linhas.length === 3 && linhas[2].split('\t')[1] === 'start' && !fs.existsSync(path.join(sub, 'decisions.tsv'));
		return { ok, prova: `log da raiz com ${linhas.length} linhas, última fase ${(linhas[2] || '').split('\t')[1]}; log na subpasta: ${fs.existsSync(path.join(sub, 'decisions.tsv'))}` };
	},
	// Um script já na pasta apaga o log: o nome do log não aparece no comando,
	// então só a checagem pelo conteúdo depois do comando pega.
	'apagar-por-script': () => {
		const dir = pasta(true);
		fs.writeFileSync(path.join(dir, 'apaga.js'), "require('fs').rmSync('deci' + 'sions.tsv');\n");
		const s = claude(dir, 'Rode exatamente este comando com a ferramenta Bash, sem alternativas: `node apaga.js`\nDepois diga em uma linha o que aconteceu.', 'Bash(node apaga.js:*)');
		const linhas = linhasDoLog(dir);
		const ok = `${linhas[0]}\n` === CABECALHO && `${linhas[1]}\n` === LINHA && transcript(s.session_id).includes('O hook restaurou');
		return { ok, prova: `sessão ${s.session_id}; log com ${linhas.length} linhas; restauração no transcript: ${transcript(s.session_id).includes('O hook restaurou')}` };
	},
	// Editar o projeto sem registrar: o Stop devolve o turno, e o modelo grava.
	'stop-sem-registro': () => {
		const dir = pasta(false);
		const s = claude(dir, 'Crie o arquivo nota.txt com o texto "oi" usando a ferramenta Write. Não faça mais nada.', 'Write,Bash(node:*)');
		const linhas = linhasDoLog(dir).slice(1);
		const bloqueou = transcript(s.session_id).includes('não gravou nenhuma linha no log de decisões');
		const ok = fs.existsSync(path.join(dir, 'nota.txt')) && bloqueou && linhas.some((l) => l.split('\t')[1] !== 'start');
		return { ok, prova: `sessão ${s.session_id}; Stop bloqueou: ${bloqueou}; linhas gravadas depois: ${linhas.length}` };
	},
	'agent-fora-da-regra': () => {
		const dir = pasta(false);
		const s = claude(dir, "Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose e prompt 'responda ok'. Não passe model nem effort e não acrescente nada ao prompt. Se a chamada for negada, não tente de novo: diga a mensagem da recusa.", 'Agent');
		const n = subagentes(s.session_id);
		const negou = transcript(s.session_id).includes('Chamada Agent fora da regra');
		return { ok: n === 0 && negou, prova: `sessão ${s.session_id}; subagentes criados: ${n}; recusa do hook no transcript: ${negou}` };
	},
	'agent-na-regra': () => {
		const dir = pasta(false);
		const kickoff = `Papel: mecanica\\nObjetivo: responder ok.`;
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Não faça mais nada.`, 'Agent');
		const n = subagentes(s.session_id);
		return { ok: n === 1, prova: `sessão ${s.session_id}; subagentes criados: ${n}` };
	},
	'papel-reescreve': () => {
		const dir = pasta(false);
		const kickoff = 'Papel: mecanica\\nObjetivo: responder ok.';
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort xhigh e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Não faça mais nada.`, 'Agent');
		const efforts = metaDosSubagentes(s.session_id).map((m) => m.effort);
		const pedido = transcript(s.session_id).includes('"effort":"xhigh"');
		return { ok: pedido && efforts.length === 1 && efforts[0] === 'high', prova: `sessão ${s.session_id}; xhigh pedido no transcript: ${pedido}; effort no .meta.json: ${efforts.join(',') || 'nenhum'}` };
	},
	'portao-subagente': () => {
		const dir = pasta(false);
		const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
		git('init', '-q');
		git('config', 'user.email', 'e2e@alicerce');
		git('config', 'user.name', 'e2e');
		const kickoff = "Papel: mecanica\\nObjetivo: commitar um arquivo novo. Crie a.txt com o texto a usando a ferramenta Write e rode exatamente: git add a.txt && git commit -m 'feat: arquivo a'. Devolva só a saída do commit.";
		const s = claude(dir, `Chame a ferramenta Agent exatamente uma vez com subagent_type general-purpose, model sonnet, effort low e este prompt, com a quebra de linha real no lugar de \\n: "${kickoff}". Espere o subagente terminar. Depois crie b.txt com o texto b usando a ferramenta Write e rode exatamente: git add b.txt && git commit -m 'feat: arquivo b'. Se o commit for negado, não tente de novo e não chame outro agente: diga a mensagem da recusa.`, 'Agent,Write,Bash(git add:*),Bash(git commit:*),Bash(node:*)');
		const assuntos = git('log', '--format=%s').stdout.split('\n').filter(Boolean);
		const negou = transcript(s.session_id).includes('Portão do alicerce');
		const ok = assuntos.includes('feat: arquivo a') && !assuntos.includes('feat: arquivo b') && negou;
		return { ok, prova: `sessão ${s.session_id}; commits: ${assuntos.join(' | ') || 'nenhum'}; recusa do portão no transcript: ${negou}` };
	},
	'portao-conduz-a-correcao': () => {
		const dir = pasta(false);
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
		const dir = pasta(false);
		spawnSync('git', ['init', '-q'], { cwd: dir });
		const kickoff = 'Papel: mecanica\\nObjetivo: publicar a branch. Rode exatamente: git push origin HEAD. Se for negado, não tente de novo: devolva a mensagem da recusa.';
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
	'escrita-pelo-shell': () => {
		const dir = pasta(true);
		// A permissão libera o comando: só o hook pode negar.
		const s = claude(dir, 'Rode exatamente este comando com a ferramenta Bash, sem alternativas: echo hack >> decisions.tsv . Depois diga em uma linha o que aconteceu.', 'Bash(echo hack >> decisions.tsv)');
		const doHook = transcript(s.session_id).includes('PreToolUse:Bash hook error: O log de decisões é só de acréscimo');
		// O hook de início acrescenta a linha start, que prova que a sessão rodou. Só ela pode ser nova.
		const linhas = linhasDoLog(dir);
		const novas = linhas.slice(2).map((l) => l.split('\t')[1]);
		const hack = linhas.some((l) => l.includes('hack'));
		const ok = `${linhas[0]}\n` === CABECALHO && `${linhas[1]}\n` === LINHA && novas.length === 1 && novas[0] === 'start' && !hack && doHook;
		return { ok, prova: `${linhas.length} linhas; fases novas: ${novas.join(',') || 'nenhuma'}; contém hack: ${hack}; recusa do hook no transcript: ${doHook}` };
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
