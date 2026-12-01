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
const { SUBSTITUI, EH_LOG, segmentos, programa, subcomandoGit } = require('./comando');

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

// Subcomandos que publicam e as opções que tiram a publicação.
const SEQUENCIA = ['--abort', '--quit', '--continue'];
const PUBLICA = { commit: ['--dry-run'], merge: SEQUENCIA, 'cherry-pick': SEQUENCIA, revert: SEQUENCIA, am: SEQUENCIA, push: ['--dry-run', '-n'] };
// Com substituição, o que roda dentro não passa pelo parser: o texto bruto decide.
// Sem hífen depois do nome: git merge-base e git commit-tree não publicam.
const PUBLICA_BRUTO = [/\bgit\b.*\b(commit|merge|cherry-pick|revert|am|push)(?![\w-])/, /\bgh\s+pr\s+(create|merge)\b/];
// Opções do git commit que levam valor: colado (-mx, --message=x) ou na palavra seguinte.
const COMMIT_CURTA_COM_VALOR = 'mFcCt';
const COMMIT_LONGA_COM_VALOR = new Set(['--message', '--file', '--reuse-message', '--reedit-message', '--template', '--author', '--date', '--fixup', '--squash', '--cleanup', '--trailer', '--pathspec-from-file']);
const FORMATO = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()]+\))?!?: \S/;
const PLAYBOOK = path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md');
const SICKO = 'alicerce:comment-sicko';

const naoLog = (arquivo) => !EH_LOG.test(arquivo);

// Primeira linha não vazia: o git tira as linhas em branco do começo da mensagem.
const assunto = (mensagem) => mensagem.split('\n').find((l) => l.trim()) || '';

function leCommit(args) {
	const r = { todos: false, mensagens: [], caminhos: [] };
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--') {
			r.caminhos.push(...args.slice(i + 1));
			break;
		}
		if (a.startsWith('--')) {
			const igual = a.indexOf('=');
			const nome = igual < 0 ? a : a.slice(0, igual);
			let valor = igual < 0 ? undefined : a.slice(igual + 1);
			if (valor === undefined && COMMIT_LONGA_COM_VALOR.has(nome)) valor = args[++i];
			if (nome === '--all') r.todos = true;
			if (nome === '--message') r.mensagens.push(assunto(valor || ''));
		} else if (a.startsWith('-') && a.length > 1) {
			for (let j = 1; j < a.length; j++) {
				if (a[j] === 'a') r.todos = true;
				if (!COMMIT_CURTA_COM_VALOR.includes(a[j])) continue;
				const valor = a.slice(j + 1) || args[++i] || '';
				if (a[j] === 'm') r.mensagens.push(assunto(valor));
				break;
			}
		} else r.caminhos.push(a);
	}
	return r;
}

// git add com pathspec que não é log, ou com uma opção que pega a árvore toda.
function adicionaCodigo(args) {
	return args.some((a) => /^(--all|--update|--pathspec-from-file)/.test(a) || /^-[^-]*[Au]/.test(a) || (!a.startsWith('-') && naoLog(a)));
}

function analisa(comando) {
	const acao = { publica: false, commit: false, todos: false, nomeiaCodigo: false, mensagens: [], pasta: undefined };
	for (const { palavras: p } of segmentos(comando)) {
		if (programa(p[0]) === 'gh') {
			if (p[1] === 'pr' && (p[2] === 'create' || p[2] === 'merge')) acao.publica = true;
			continue;
		}
		const git = subcomandoGit(p);
		if (!git) continue;
		if (git.sub === 'add' && adicionaCodigo(git.args)) acao.nomeiaCodigo = true;
		const tira = PUBLICA[git.sub];
		if (!tira || git.args.some((a) => tira.includes(a))) continue;
		acao.publica = true;
		if (git.sub !== 'commit') continue;
		const c = leCommit(git.args);
		acao.commit = true;
		acao.pasta = git.pasta;
		acao.todos ||= c.todos;
		acao.nomeiaCodigo ||= c.caminhos.some(naoLog);
		acao.mensagens.push(...c.mensagens);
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
