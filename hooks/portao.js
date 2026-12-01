// Hook PreToolUse em Bash e PowerShell: o portão de revisão. Nega commit,
// merge, cherry-pick, revert, am, push e PR do agente principal quando o
// projeto mudou desde a última publicação aceita e o transcript não tem a
// revisão concluída: o alicerce:comment-sicko e o painel (o mesmo prompt em
// fable e em opus). Confere também a mensagem do commit.
// Chamadas de subagente passam: eles commitam o código da fase, e a revisão
// acontece na publicação do principal. Falha de leitura libera com aviso.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto } = require('./logs');
const { SUBSTITUI, EH_LOG, LEITURA, segmentos, programa, chamaScriptDoLog, subcomandoGit } = require('./comando');

// Formato dos dados.
// A linha do tempo é uma lista de eventos tirados dos transcripts. ts e
// lancadoEm são instantes em milissegundos; numa revisão, ts é o lançamento.
//   { tipo: 'mudanca', ts, arquivo, origem }          origem: 'principal' ou 'subagente'; arquivo null num commit de subagente
//   { tipo: 'publicacao', ts, comando }               do principal, com resultado sem erro
//   { tipo: 'revisao-sicko', ts, id, lancadoEm, concluido }
//   { tipo: 'revisao-agente', ts, id, prompt, model, lancadoEm, concluido }
// A ação é o que o comando faz:
//   { publica, commit, todos, nomeiaCodigo, mensagens, pasta }
// todos: commit com -a. nomeiaCodigo: git add ou git commit com caminho que não é log.
// mensagens: o assunto de cada -m literal. pasta: o -C do commit.
// Os fatos do git são os arquivos de `git diff --cached` e de `git diff`:
//   { indice: [...], arvore: [...] }

// Por subcomando que publica: as opções que tiram a publicação e as que levam
// valor na palavra seguinte. Um valor nunca conta como opção: em `-m --dry-run`,
// --dry-run é a mensagem.
const SEQUENCIA = ['--abort', '--quit', '--continue'];
const ESTRATEGIA = ['--strategy', '--strategy-option', '--cleanup'];
const SUBCOMANDOS = {
	commit: { tira: ['--dry-run'], curtas: 'mFcCt', longas: ['--message', '--file', '--reuse-message', '--reedit-message', '--template', '--author', '--date', '--fixup', '--squash', '--cleanup', '--trailer', '--pathspec-from-file'] },
	merge: { tira: SEQUENCIA, curtas: 'mFsX', longas: ['--message', '--file', '--into-name', ...ESTRATEGIA] },
	'cherry-pick': { tira: SEQUENCIA, curtas: 'mX', longas: ['--mainline', ...ESTRATEGIA] },
	revert: { tira: SEQUENCIA, curtas: 'mX', longas: ['--mainline', ...ESTRATEGIA] },
	am: { tira: SEQUENCIA, curtas: 'Cp', longas: ['--patch-format', '--directory', '--exclude', '--include', '--whitespace', '--resolvemsg', '--quoted-cr', '--empty'] },
	push: { tira: ['--dry-run', '-n'], curtas: 'o', longas: ['--repo', '--receive-pack', '--exec', '--push-option', '--recurse-submodules'] },
};
// Programas que rodam o resto da linha, com as opções que levam valor.
const EMBRULHOS = {
	env: { curtas: 'uCS', longas: ['--unset', '--chdir', '--split-string'] },
	command: {},
	sudo: { curtas: 'ugCDhprtTU', longas: ['--user', '--group', '--close-from', '--chdir', '--host', '--prompt', '--role', '--type', '--command-timeout', '--other-user'] },
	nohup: {},
	time: { curtas: 'fo', longas: ['--format', '--output'] },
	xargs: { curtas: 'IadEnLPs', longas: ['--arg-file', '--delimiter', '--eof', '--max-args', '--max-lines', '--max-procs', '--max-chars', '--process-slot-var'] },
};
// Opções do pwsh e do powershell que levam valor.
const PS_COM_VALOR = new Set(['executionpolicy', 'ep', 'ex', 'workingdirectory', 'wd', 'outputformat', 'of', 'o', 'inputformat', 'if', 'in', 'windowstyle', 'w', 'configurationname', 'config', 'settingsfile', 'custompipename', 'version', 'v']);
// Shell dentro de shell: a partir daqui, só o texto bruto decide.
const PROFUNDIDADE = 4;
// Programas que só leem ou imprimem o texto: citar git push neles não publica.
const SO_TEXTO = new Set([...LEITURA, 'echo', 'printf', 'write-output', 'write-host']);
// Quando o parser não alcança o comando, o texto bruto decide.
// Sem hífen depois do nome: git merge-base e git commit-tree não publicam.
const PUBLICA_BRUTO = [/\bgit\b.*\b(commit|merge|cherry-pick|revert|am|push)(?![\w-])/, /\bgh\s+pr\s+(create|merge)\b/];
const FORMATO = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()]+\))?!?: \S/;
const PLAYBOOK = path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md');
const SICKO = 'alicerce:comment-sicko';

const naoLog = (arquivo) => !EH_LOG.test(arquivo);

// Primeira linha não vazia: o git tira as linhas em branco do começo da mensagem.
const assunto = (mensagem) => mensagem.split('\n').find((l) => l.trim()) || '';

// Lê as opções de args. Com `paraNoComando`, para na primeira palavra que não é
// opção e devolve dali em diante em `resto`. O nome longo vale abreviado, como no git.
function leOpcoes(args, { curtas = '', longas = [] }, paraNoComando = false) {
	const r = { opcoes: [], caminhos: [], resto: [] };
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--' || a === '--end-of-options') {
			r[paraNoComando ? 'resto' : 'caminhos'].push(...args.slice(i + 1));
			break;
		}
		if (a.startsWith('--')) {
			const igual = a.indexOf('=');
			const dado = igual < 0 ? a : a.slice(0, igual);
			const nome = longas.find((l) => l.startsWith(dado)) || dado;
			r.opcoes.push({ nome, valor: igual >= 0 ? a.slice(igual + 1) : longas.includes(nome) ? args[++i] : undefined });
		} else if (/^-[^-]/.test(a)) {
			for (let j = 1; j < a.length; j++) {
				const nome = `-${a[j]}`;
				if (!curtas.includes(a[j])) {
					r.opcoes.push({ nome });
					continue;
				}
				r.opcoes.push({ nome, valor: a.slice(j + 1) || args[++i] });
				break;
			}
		} else if (paraNoComando) {
			r.resto = args.slice(i);
			break;
		} else r.caminhos.push(a);
	}
	return r;
}

// Palavras de volta a uma linha de comando, com aspas onde o parser precisa delas.
const juntaPalavras = (palavras) => palavras.map((w) => (w === '' || /[\s;&|"'<>]/.test(w) ? (w.includes('"') ? `'${w}'` : `"${w}"`) : w)).join(' ');

// O texto que um shell roda com -c, ou undefined quando ele roda um arquivo ou a entrada.
function textoDoShell(args) {
	let comC = false;
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (['-o', '+o', '-O', '+O', '--rcfile', '--init-file'].includes(a)) i++;
		else if (/^[-+]/.test(a)) comC ||= /^-[^-]*c/.test(a);
		else return comC ? a : undefined;
	}
	return undefined;
}

function textoDoPowerShell(args) {
	for (let i = 0; i < args.length; i++) {
		// Sem -Command nem -File, o powershell.exe lê o primeiro argumento solto como comando.
		if (!/^[-/]/.test(args[i])) return juntaPalavras(args.slice(i));
		const nome = args[i].slice(1).toLowerCase();
		if (nome.startsWith('c') && 'command'.startsWith(nome)) return juntaPalavras(args.slice(i + 1));
		if (nome === 'e' || nome === 'ec' || (nome.startsWith('en') && 'encodedcommand'.startsWith(nome))) return Buffer.from(args[i + 1] || '', 'base64').toString('utf16le');
		if (nome.startsWith('f') && 'file'.startsWith(nome)) return undefined;
		if (PS_COM_VALOR.has(nome)) i++;
	}
	return undefined;
}

function textoDoCmd(args) {
	for (let i = 0; i < args.length; i++) {
		if (/^\/[ckr]$/i.test(args[i])) return juntaPalavras(args.slice(i + 1));
		if (/^\/[ckr]/i.test(args[i])) return juntaPalavras([args[i].slice(2), ...args.slice(i + 1)]);
		if (!args[i].startsWith('/')) return undefined;
	}
	return undefined;
}

const SHELLS = { sh: textoDoShell, bash: textoDoShell, zsh: textoDoShell, dash: textoDoShell, ksh: textoDoShell, pwsh: textoDoPowerShell, powershell: textoDoPowerShell, cmd: textoDoCmd };

// O comando que um segmento roda de fato, sem atribuições VAR=valor na frente e
// sem embrulhos: as palavras dele, ou o texto que um shell roda, para ler de novo.
function desembrulha(palavras) {
	let p = palavras;
	for (;;) {
		const atribuicoes = p.findIndex((w) => !/^[A-Za-z_]\w*=/.test(w));
		p = atribuicoes < 0 ? [] : p.slice(atribuicoes);
		const prog = programa(p[0]);
		if (EMBRULHOS[prog]) {
			const o = leOpcoes(p.slice(1), EMBRULHOS[prog], true);
			const dividida = o.opcoes.find((x) => x.nome === '-S' || x.nome === '--split-string');
			if (prog === 'env' && dividida) return { texto: [dividida.valor || '', juntaPalavras(o.resto)].join(' ') };
			p = o.resto;
			continue;
		}
		const texto = SHELLS[prog]?.(p.slice(1));
		return texto === undefined ? { palavras: p } : { texto };
	}
}

// git add com pathspec que não é log, ou com uma opção que pega a árvore toda.
function adicionaCodigo(args) {
	return args.some((a) => /^(--all|--update|--pathspec-from-file)/.test(a) || /^-[^-]*[Au]/.test(a) || (!a.startsWith('-') && naoLog(a)));
}

const nenhuma = () => ({ publica: false, commit: false, todos: false, nomeiaCodigo: false, mensagens: [], pasta: undefined });
const bruta = (texto) => ({ ...nenhuma(), publica: PUBLICA_BRUTO.some((re) => re.test(texto)) });

function doSegmento(palavras, profundidade) {
	const acao = nenhuma();
	const alvo = desembrulha(palavras);
	if (alvo.texto !== undefined) return profundidade < PROFUNDIDADE ? analisa(alvo.texto, profundidade + 1) : bruta(alvo.texto);
	const p = alvo.palavras;
	const prog = programa(p[0]);
	if (!p.length || SO_TEXTO.has(prog) || chamaScriptDoLog(p)) return acao;
	if (prog === 'gh') return { ...acao, publica: p[1] === 'pr' && (p[2] === 'create' || p[2] === 'merge') };
	// Programa que o parser não entende, como timeout, node -e ou find -exec: o texto do segmento decide.
	if (prog !== 'git') return bruta(p.join(' '));
	const git = subcomandoGit(p);
	if (!git) return acao;
	if (git.sub === 'add') acao.nomeiaCodigo = adicionaCodigo(git.args);
	const regras = SUBCOMANDOS[git.sub];
	if (!regras) return acao;
	const { opcoes, caminhos } = leOpcoes(git.args, regras);
	if (opcoes.some((o) => regras.tira.includes(o.nome))) return acao;
	acao.publica = true;
	if (git.sub !== 'commit') return acao;
	return {
		...acao,
		commit: true,
		pasta: git.pasta,
		todos: opcoes.some((o) => o.nome === '-a' || o.nome === '--all'),
		nomeiaCodigo: caminhos.some(naoLog),
		mensagens: opcoes.filter((o) => o.nome === '-m' || o.nome === '--message').map((o) => assunto(o.valor || '')),
	};
}

function analisa(comando, profundidade = 0) {
	const acao = nenhuma();
	for (const { palavras } of segmentos(comando)) {
		const s = doSegmento(palavras, profundidade);
		acao.publica ||= s.publica;
		acao.commit ||= s.commit;
		acao.todos ||= s.todos;
		acao.nomeiaCodigo ||= s.nomeiaCodigo;
		acao.mensagens.push(...s.mensagens);
		acao.pasta ??= s.pasta;
	}
	if (SUBSTITUI.test(comando)) {
		acao.mensagens = [];
		if (PUBLICA_BRUTO.some((re) => re.test(comando))) acao.publica = true;
	}
	return acao;
}

function textoDe(conteudo) {
	if (typeof conteudo === 'string') return conteudo;
	return Array.isArray(conteudo) ? conteudo.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('\n') : '';
}

function dentroDe(raiz, arquivo) {
	const rel = path.relative(raiz, path.resolve(raiz, arquivo));
	return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// Monta a linha do tempo a partir das entradas já lidas dos transcripts.
// O arquivo repete chamadas, uma cópia sem timestamp: conta cada id uma vez.
function linhaDoTempo(principal, subagentes, raiz) {
	// Sem espalhar a lista em Math.max: um transcript longo estoura a pilha.
	const fim = principal.reduce((maior, e) => Math.max(maior, Date.parse(e.timestamp) || -Infinity), -Infinity);
	const resultados = new Map();
	const notificados = new Set();
	for (const e of principal) {
		const conteudo = e.type === 'user' ? e.message?.content : undefined;
		// A notificação de fim de um agente chega como mensagem do usuário ou, com o modelo ocupado, como comando na fila.
		const avisos = e.attachment?.type === 'queued_command' ? textoDe(e.attachment.prompt) : textoDe(conteudo);
		for (const aviso of avisos.split('<task-notification>').slice(1)) {
			const id = /<tool-use-id>([^<]*)<\/tool-use-id>/.exec(aviso);
			if (id && /<status>completed<\/status>/.test(aviso)) notificados.add(id[1]);
		}
		if (!Array.isArray(conteudo)) continue;
		for (const b of conteudo) if (b?.type === 'tool_result') resultados.set(b.tool_use_id, { erro: b.is_error === true, texto: textoDe(b.content) });
	}
	const eventos = [];
	const vistos = new Set();
	const usos = (entradas, origem) => {
		for (const e of entradas) {
			const ts = Date.parse(e.timestamp);
			if (!Number.isFinite(ts) || ts > fim || !Array.isArray(e.message?.content)) continue;
			for (const b of e.message.content) {
				if (b?.type !== 'tool_use' || vistos.has(b.id)) continue;
				vistos.add(b.id);
				eventos.push(...eventoDe(b, ts, origem));
			}
		}
	};
	const eventoDe = (b, ts, origem) => {
		const input = b.input || {};
		if (['Edit', 'Write', 'NotebookEdit'].includes(b.name)) {
			const arquivo = String(input.file_path || input.notebook_path || '');
			return dentroDe(raiz, arquivo) && naoLog(arquivo) ? [{ tipo: 'mudanca', ts, arquivo, origem }] : [];
		}
		if (b.name === 'Bash' || b.name === 'PowerShell') {
			const comando = String(input.command || '');
			if (!analisa(comando).publica) return [];
			if (origem === 'subagente') return [{ tipo: 'mudanca', ts, arquivo: null, origem }];
			const r = resultados.get(b.id);
			return r && !r.erro ? [{ tipo: 'publicacao', ts, comando }] : [];
		}
		if (b.name === 'Agent' && origem === 'principal') {
			const r = resultados.get(b.id);
			const concluido = (Boolean(r) && !r.erro && !r.texto.trimStart().startsWith('Async agent launched')) || (notificados.has(b.id) && !r?.erro);
			if (input.subagent_type === SICKO) return [{ tipo: 'revisao-sicko', ts, id: b.id, lancadoEm: ts, concluido }];
			return [{ tipo: 'revisao-agente', ts, id: b.id, prompt: String(input.prompt || ''), model: String(input.model || ''), lancadoEm: ts, concluido }];
		}
		return [];
	};
	usos(principal, 'principal');
	for (const entradas of subagentes) usos(entradas, 'subagente');
	return eventos;
}

// O que falta na revisão de uma janela.
function faltaNaRevisao(janela) {
	const concluidas = janela.filter((e) => e.concluido);
	const agentes = concluidas.filter((e) => e.tipo === 'revisao-agente');
	const em = (modelo) => agentes.filter((e) => e.model.toLowerCase() === modelo);
	const falta = [];
	if (!concluidas.some((e) => e.tipo === 'revisao-sicko')) falta.push('sicko');
	const fable = new Set(em('fable').map((e) => e.prompt));
	const opus = em('opus');
	if (!opus.some((e) => fable.has(e.prompt))) falta.push(opus.length ? 'painel-sem-fable' : 'painel');
	return falta;
}

// A decisão, pura: a linha do tempo, a ação e os fatos do git.
function decide(eventos, acao, fatos) {
	const inicio = Math.max(...eventos.filter((e) => e.tipo === 'publicacao').map((e) => e.ts));
	const janela = eventos.filter((e) => e.ts > inicio);
	const levaCodigo = acao.commit && (acao.nomeiaCodigo || fatos.indice.some(naoLog) || (acao.todos && fatos.arvore.some(naoLog)));
	const falta = janela.some((e) => e.tipo === 'mudanca') || levaCodigo ? faltaNaRevisao(janela) : [];
	if (acao.mensagens.some((m) => !FORMATO.test(m))) falta.push('mensagem');
	return falta.length ? { libera: false, falta } : { libera: true };
}

const FALTA = {
	sicko: `uma chamada Agent do ${SICKO}, concluída`,
	painel: 'o painel: duas chamadas Agent com o mesmo prompt, uma com model fable e outra com model opus, as duas concluídas',
	'painel-sem-fable': 'o par do painel: há chamada Agent em opus sem outra em fable com o mesmo prompt, as duas concluídas',
};

function motivo(falta) {
	const partes = [];
	const revisao = falta.filter((f) => FALTA[f]).map((f) => FALTA[f]);
	if (revisao.length) {
		partes.push(`Portão de revisão do alicerce: o projeto mudou desde a última publicação aceita, e falta ${revisao.join('; e ')}. A janela começa na última publicação aceita desta sessão (commit, merge, cherry-pick, revert, am, push ou PR): só contam revisões lançadas depois dela e já concluídas. Siga o playbook antes-do-commit, em ${PLAYBOOK}. O usuário pode publicar ele mesmo, fora do portão, com \`! git commit ...\`.`);
	}
	if (falta.includes('mensagem')) {
		partes.push('A mensagem do commit precisa começar com type(scope): subject, com type entre feat, fix, docs, style, refactor, perf, test, build, ci, chore e revert; o scope e o ! são opcionais. Exemplo: fix(hooks): confere o -C do git.');
	}
	return partes.join(' ');
}

function linhasJson(arquivo) {
	return fs
		.readFileSync(arquivo, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((l) => {
			try {
				return JSON.parse(l);
			} catch {
				return null;
			}
		})
		.filter(Boolean);
}

// Arquivos que o git lista, ou nenhum se o git falha: sem fato extra.
function arquivosDoGit(pasta, args) {
	try {
		return execFileSync('git', ['-C', pasta, ...args, '--name-only', '-z'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
	} catch {
		return [];
	}
}

function sai(objeto) {
	if (objeto) process.stdout.write(JSON.stringify(objeto));
	process.exit(0);
}

function principal() {
	let evento;
	try {
		evento = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch (erro) {
		sai({ systemMessage: `alicerce portão: entrada ilegível, publicação liberada sem conferir a revisão (${erro.message})` });
	}
	const transcript = evento.transcript_path;
	if (evento.agent_id || (transcript && path.basename(path.dirname(transcript)) === 'subagents')) sai();
	const acao = analisa(String(evento.tool_input?.command || ''));
	if (!acao.publica) sai();
	try {
		let entradas;
		try {
			entradas = linhasJson(transcript);
		} catch (erro) {
			sai({ systemMessage: `alicerce portão: transcript ausente ou ilegível, publicação liberada sem conferir a revisão (${erro.message})` });
		}
		const pastaSub = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents');
		let subagentes = [];
		try {
			subagentes = fs.readdirSync(pastaSub).filter((f) => f.endsWith('.jsonl')).map((f) => linhasJson(path.join(pastaSub, f)));
		} catch {
			// Sessão sem subagentes.
		}
		const cwd = evento.cwd || process.cwd();
		const eventos = linhaDoTempo(entradas, subagentes, raizDoProjeto(cwd));
		const pasta = path.resolve(cwd, acao.pasta || '.');
		const fatos = acao.commit ? { indice: arquivosDoGit(pasta, ['diff', '--cached']), arvore: acao.todos ? arquivosDoGit(pasta, ['diff']) : [] } : { indice: [], arvore: [] };
		const r = decide(eventos, acao, fatos);
		if (r.libera) sai();
		sai({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: motivo(r.falta) } });
	} catch (erro) {
		sai({ systemMessage: `alicerce portão: a revisão desta publicação não foi conferida (${erro.message})` });
	}
}

if (require.main === module) principal();

module.exports = { analisa, linhaDoTempo, decide };
