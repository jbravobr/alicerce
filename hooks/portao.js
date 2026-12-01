const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto } = require('./logs');
const { SUBSTITUICAO_DE_COMANDO_OU_PROCESSO, EH_LOG, LEITURA, segmentos, programa, chamaScriptDoLog, subcomandoGit } = require('./comando');

const SEQUENCIA = ['--abort', '--quit', '--continue'];
const ESTRATEGIA = ['--strategy', '--strategy-option', '--cleanup'];
const SUBCOMANDOS = {
	commit: { isentas: ['--dry-run'], curtasComValor: 'mFcCt', longasComValor: ['--message', '--file', '--reuse-message', '--reedit-message', '--template', '--author', '--date', '--fixup', '--squash', '--cleanup', '--trailer', '--pathspec-from-file'] },
	merge: { isentas: SEQUENCIA, curtasComValor: 'mFsX', longasComValor: ['--message', '--file', '--into-name', ...ESTRATEGIA] },
	'cherry-pick': { isentas: SEQUENCIA, curtasComValor: 'mX', longasComValor: ['--mainline', ...ESTRATEGIA] },
	revert: { isentas: SEQUENCIA, curtasComValor: 'mX', longasComValor: ['--mainline', ...ESTRATEGIA] },
	am: { isentas: SEQUENCIA, curtasComValor: 'Cp', longasComValor: ['--patch-format', '--directory', '--exclude', '--include', '--whitespace', '--resolvemsg', '--quoted-cr', '--empty'] },
	push: { isentas: ['--dry-run', '-n'], curtasComValor: 'o', longasComValor: ['--repo', '--receive-pack', '--exec', '--push-option', '--recurse-submodules'] },
};
const EMBRULHOS = {
	env: { curtasComValor: 'uCS', longasComValor: ['--unset', '--chdir', '--split-string'] },
	command: {},
	sudo: { curtasComValor: 'ugCDhprtTU', longasComValor: ['--user', '--group', '--close-from', '--chdir', '--host', '--prompt', '--role', '--type', '--command-timeout', '--other-user'] },
	nohup: {},
	time: { curtasComValor: 'fo', longasComValor: ['--format', '--output'] },
	xargs: { curtasComValor: 'IadEnLPs', longasComValor: ['--arg-file', '--delimiter', '--eof', '--max-args', '--max-lines', '--max-procs', '--max-chars', '--process-slot-var'] },
};
const PS_COM_VALOR = new Set(['executionpolicy', 'ep', 'ex', 'workingdirectory', 'wd', 'outputformat', 'of', 'o', 'inputformat', 'if', 'in', 'windowstyle', 'w', 'configurationname', 'config', 'settingsfile', 'custompipename', 'version', 'v']);
const LIMITE_DE_SHELLS_ANINHADOS = 4;
const SO_TEXTO = new Set([...LEITURA, 'echo', 'printf', 'write-output', 'write-host']);
// Sem hífen depois do nome: git merge-base e git commit-tree não publicam.
const PUBLICA_BRUTO = [/\bgit\b.*\b(commit|merge|cherry-pick|revert|am|push)(?![\w-])/, /\bgh\s+pr\s+(create|merge)\b/];
const EXPANDE_VARIAVEL = /\$\{/;
const FORMATO = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()]+\))?!?: \S/;
const PLAYBOOK = path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md');
const SICKO = 'alicerce:comment-sicko';

const naoLog = (arquivo) => !EH_LOG.test(arquivo);

// Os eventos da linha do tempo. ts é o instante em milissegundos; numa revisão, o do lançamento.
const evento = {
	mudanca: (ts, arquivo, origem) => ({ tipo: 'mudanca', ts, arquivo, origem }),
	publicacao: (ts, comando) => ({ tipo: 'publicacao', ts, comando }),
	commitDeSubagente: (ts, comando) => ({ tipo: 'commit-de-subagente', ts, comando }),
	revisao: (ts, { id, agente, prompt, model, concluido }) => ({ tipo: 'revisao', ts, id, agente, prompt, model, concluido }),
};
const mudaOProjeto = (e) => e.tipo === 'mudanca' || e.tipo === 'commit-de-subagente';

// Primeira linha não vazia: o git tira as linhas em branco do começo da mensagem.
const assunto = (mensagem) => mensagem.split('\n').find((l) => l.trim()) || '';

const FIM_DAS_OPCOES = new Set(['--', '--end-of-options']);
const ehOpcao = (a) => /^--./.test(a) || /^-[^-]/.test(a);

// Lê a opção de args[i] para opcoes e devolve o índice da última palavra que ela
// consumiu. O nome longo vale abreviado, como no git.
function leOpcao(args, i, { curtasComValor = '', longasComValor = [] }, opcoes) {
	const a = args[i];
	if (a.startsWith('--')) {
		const igual = a.indexOf('=');
		const dado = igual < 0 ? a : a.slice(0, igual);
		const nome = longasComValor.find((l) => l.startsWith(dado)) || dado;
		opcoes.push({ nome, valor: igual >= 0 ? a.slice(igual + 1) : longasComValor.includes(nome) ? args[++i] : undefined });
		return i;
	}
	for (let j = 1; j < a.length; j++) {
		const nome = `-${a[j]}`;
		if (!curtasComValor.includes(a[j])) {
			opcoes.push({ nome });
			continue;
		}
		opcoes.push({ nome, valor: a.slice(j + 1) || args[++i] });
		break;
	}
	return i;
}

// As opções e os caminhos de um subcomando.
function leOpcoes(args, regras) {
	const opcoes = [];
	const caminhos = [];
	for (let i = 0; i < args.length; i++) {
		if (FIM_DAS_OPCOES.has(args[i])) {
			caminhos.push(...args.slice(i + 1));
			break;
		}
		if (ehOpcao(args[i])) i = leOpcao(args, i, regras, opcoes);
		else caminhos.push(args[i]);
	}
	return { opcoes, caminhos };
}

// As opções de um embrulho e o comando que ele roda, da primeira palavra que não é opção em diante.
function leAteOComando(args, regras) {
	const opcoes = [];
	for (let i = 0; i < args.length; i++) {
		if (FIM_DAS_OPCOES.has(args[i])) return { opcoes, resto: args.slice(i + 1) };
		if (!ehOpcao(args[i])) return { opcoes, resto: args.slice(i) };
		i = leOpcao(args, i, regras, opcoes);
	}
	return { opcoes, resto: [] };
}

const juntaPalavras = (palavras) => palavras.map((w) => (w === '' || /[\s;&|"'<>]/.test(w) ? (w.includes('"') ? `'${w}'` : `"${w}"`) : w)).join(' ');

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

function desembrulha(palavras) {
	let p = palavras;
	for (;;) {
		const atribuicoes = p.findIndex((w) => !/^[A-Za-z_]\w*=/.test(w));
		p = atribuicoes < 0 ? [] : p.slice(atribuicoes);
		const prog = programa(p[0]);
		if (EMBRULHOS[prog]) {
			const o = leAteOComando(p.slice(1), EMBRULHOS[prog]);
			const dividida = o.opcoes.find((x) => x.nome === '-S' || x.nome === '--split-string');
			if (prog === 'env' && dividida) return { texto: [dividida.valor || '', juntaPalavras(o.resto)].join(' ') };
			p = o.resto;
			continue;
		}
		const texto = SHELLS[prog]?.(p.slice(1));
		return texto === undefined ? { palavras: p } : { texto };
	}
}

function adicionaCodigo(args) {
	return args.some((a) => /^(--all|--update|--pathspec-from-file)/.test(a) || /^-[^-]*[Au]/.test(a) || (!a.startsWith('-') && naoLog(a)));
}

const nenhuma = () => ({ publica: false, commit: false, todos: false, nomeiaCodigo: false, mensagens: [], pasta: undefined });
const bruta = (texto) => ({ ...nenhuma(), publica: PUBLICA_BRUTO.some((re) => re.test(texto)) });

function doSegmento(palavras, profundidade) {
	const acao = nenhuma();
	const alvo = desembrulha(palavras);
	if (alvo.texto !== undefined) return profundidade < LIMITE_DE_SHELLS_ANINHADOS ? analisa(alvo.texto, profundidade + 1) : bruta(alvo.texto);
	const p = alvo.palavras;
	const prog = programa(p[0]);
	if (!p.length || SO_TEXTO.has(prog) || chamaScriptDoLog(p)) return acao;
	if (prog === 'gh') return { ...acao, publica: p[1] === 'pr' && (p[2] === 'create' || p[2] === 'merge') };
	if (prog !== 'git') return bruta(p.join(' '));
	const git = subcomandoGit(p);
	if (!git) return acao;
	if (git.sub === 'add') acao.nomeiaCodigo = adicionaCodigo(git.args);
	const regras = SUBCOMANDOS[git.sub];
	if (!regras) return acao;
	const { opcoes, caminhos } = leOpcoes(git.args, regras);
	if (opcoes.some((o) => regras.isentas.includes(o.nome))) return acao;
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
	if (SUBSTITUICAO_DE_COMANDO_OU_PROCESSO.test(comando) || EXPANDE_VARIAVEL.test(comando)) {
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
			return dentroDe(raiz, arquivo) && naoLog(arquivo) ? [evento.mudanca(ts, arquivo, origem)] : [];
		}
		if (b.name === 'Bash' || b.name === 'PowerShell') {
			const comando = String(input.command || '');
			if (!analisa(comando).publica) return [];
			if (origem === 'subagente') return [evento.commitDeSubagente(ts, comando)];
			const r = resultados.get(b.id);
			return r && !r.erro ? [evento.publicacao(ts, comando)] : [];
		}
		if (b.name === 'Agent' && origem === 'principal') {
			const r = resultados.get(b.id);
			const concluido = (Boolean(r) && !r.erro && !r.texto.trimStart().startsWith('Async agent launched')) || (notificados.has(b.id) && !r?.erro);
			return [evento.revisao(ts, { id: b.id, agente: String(input.subagent_type || ''), prompt: String(input.prompt || ''), model: String(input.model || ''), concluido })];
		}
		return [];
	};
	usos(principal, 'principal');
	for (const entradas of subagentes) usos(entradas, 'subagente');
	return eventos;
}

function faltaNaRevisao(janela) {
	const concluidas = janela.filter((e) => e.tipo === 'revisao' && e.concluido);
	const painel = concluidas.filter((e) => e.agente !== SICKO);
	const em = (modelo) => painel.filter((e) => e.model.toLowerCase() === modelo);
	const falta = [];
	if (!concluidas.some((e) => e.agente === SICKO)) falta.push('sicko');
	const fable = new Set(em('fable').map((e) => e.prompt));
	const opus = em('opus');
	if (!opus.some((e) => fable.has(e.prompt))) falta.push(opus.length ? 'painel-sem-fable' : 'painel');
	return falta;
}

function decide(eventos, acao, fatos) {
	const inicio = Math.max(...eventos.filter((e) => e.tipo === 'publicacao').map((e) => e.ts));
	const janela = eventos.filter((e) => e.ts > inicio);
	const levaCodigo = acao.commit && (acao.nomeiaCodigo || fatos.indice.some(naoLog) || (acao.todos && fatos.arvore.some(naoLog)));
	const falta = janela.some(mudaOProjeto) || levaCodigo ? faltaNaRevisao(janela) : [];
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

module.exports = { analisa, linhaDoTempo, decide, evento };
