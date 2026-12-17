const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto } = require('./logs');
const { lePapel, temEsforcoDoPapel } = require('./papeis');
const { ehLeve, relatorioDe } = require('./achado');
const { CONFIG, leProva, emRisco, ehOTeste } = require('./prova');
const { EH_LOG, LEITURA, le, programa, chamaScriptDoLog, subcomandoGit } = require('./comando');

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
	exec: {},
	sudo: { curtasComValor: 'ugCDhprtTU', longasComValor: ['--user', '--group', '--close-from', '--chdir', '--host', '--prompt', '--role', '--type', '--command-timeout', '--other-user'] },
	nohup: {},
	time: { curtasComValor: 'fo', longasComValor: ['--format', '--output'] },
};
const PS_COM_VALOR = new Set(['executionpolicy', 'ep', 'ex', 'workingdirectory', 'wd', 'outputformat', 'of', 'o', 'inputformat', 'if', 'in', 'windowstyle', 'w', 'configurationname', 'config', 'settingsfile', 'custompipename', 'version', 'v']);
const LIMITE_DE_SHELLS_ANINHADOS = 4;
// Leitores puros: só leem ou imprimem o texto dos argumentos, e citar git push neles
// não publica. Fora deles, do git, do gh e dos shells, o texto bruto decide.
const SO_TEXTO = new Set([...LEITURA, 'echo', 'printf', 'write-output', 'write-host', 'findstr', 'chmod', 'jq', 'uniq', 'where-object', 'select-object', 'sort-object', 'out-null', 'out-host', 'out-string', 'format-table', 'format-list', 'true', 'false', 'test', '[', 'pwd', 'sleep', 'start-sleep']);

// Os scripts do sed: os de -e e --expression ou, sem eles, o primeiro argumento
// solto. null quando o script vem de arquivo.
function scriptsDoSed(args) {
	const scripts = [];
	let solto;
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--') {
			solto ??= args[i + 1];
			break;
		}
		if (a.startsWith('--')) {
			const [nome, valor] = a.split(/=(.*)/s);
			if (nome.length > 2 && '--expression'.startsWith(nome)) scripts.push(valor ?? args[++i] ?? '');
			else if (nome.length > 3 && '--file'.startsWith(nome)) return null;
			else if (nome.length > 2 && '--line-length'.startsWith(nome) && valor === undefined) i++;
		} else if (/^-[^-]/.test(a)) {
			for (let j = 1; j < a.length; j++) {
				if (a[j] === 'f') return null;
				if (a[j] === 'e') {
					scripts.push(a.slice(j + 1) || args[++i] || '');
					break;
				}
				if (a[j] === 'l' && j === a.length - 1) i++;
				if (a[j] === 'l' || a[j] === 'i') break;
			}
		} else solto ??= a;
	}
	return scripts.length ? scripts : solto === undefined ? [] : [solto];
}

// O programa do awk: os de -e e --source ou, sem eles, o primeiro argumento solto.
// null quando ele vem de arquivo ou de biblioteca.
function programasDoAwk(args) {
	const programas = [];
	let solto;
	for (let i = 0; i < args.length; i++) {
		const a = args[i];
		if (a === '--') {
			solto ??= args[i + 1];
			break;
		}
		if (a.startsWith('--')) {
			const [nome, valor] = a.split(/=(.*)/s);
			const abrevia = (opcao) => nome.length > 3 && opcao.startsWith(nome);
			if (['--file', '--exec', '--include', '--load'].some(abrevia)) return null;
			if (abrevia('--source')) programas.push(valor ?? args[++i] ?? '');
			else if (valor === undefined && ['--field-separator', '--assign'].some(abrevia)) i++;
		} else if (/^-[^-]/.test(a)) {
			if (/^-[fEil]/.test(a)) return null;
			if (a[1] === 'e') programas.push(a.slice(2) || args[++i] || '');
			else if (/^-[Fv]$/.test(a)) i++;
		} else solto ??= a;
	}
	return programas.length ? programas : solto === undefined ? [] : [solto];
}

// Sem os endereços /.../ e o miolo de s///, sobra o que é comando e flag do sed.
const comandosDoSed = (script) => script.replace(/s(.)(?:\\.|(?!\1).)*?\1(?:\\.|(?!\1).)*?\1/gs, 's').replace(/\/(?:\\.|[^/\\])*\//g, '');
const awkExecuta = (args) => {
	const programas = programasDoAwk(args);
	return programas === null || programas.some((p) => /\bsystem\s*\(|\|\s*&?\s*getline|\bprintf?\b[^;{}]*\|/.test(p));
};
// Leitores com um recurso que executa comando: leem só sem ele. Na dúvida, executam.
// sed: o comando e, a flag e de s///e e o w ou W que grava arquivo.
const EXECUTA_COMANDO = {
	rg: (args) => args.some((a) => /^--pre(-glob)?(=|$)/.test(a)),
	sed: (args) => {
		const scripts = scriptsDoSed(args);
		return scripts === null || scripts.some((s) => /[ewW]/.test(comandosDoSed(s)));
	},
	awk: awkExecuta,
	gawk: awkExecuta,
	mawk: awkExecuta,
	nawk: awkExecuta,
	sort: (args) => args.some((a) => a.split('=')[0].length > 3 && '--compress-program'.startsWith(a.split('=')[0])),
};
const soLe = (prog, args) => SO_TEXTO.has(prog) || (Object.hasOwn(EXECUTA_COMANDO, prog) && !EXECUTA_COMANDO[prog](args));
// Os leitores que gravam num arquivo com estas opções.
const awkGrava = (args) => args.includes('inplace') || /\bprintf?\b[^;{}|]*>/.test(args.join(' '));
const ESCREVE_COM = {
	sed: (args) => args.some((a) => /^(-[^-]*i|--in-place)/.test(a)),
	awk: awkGrava,
	gawk: awkGrava,
	mawk: awkGrava,
	nawk: awkGrava,
	sort: (args) => args.some((a) => /^(-[^-]*o|--output)/.test(a)),
	uniq: (args) => args.filter((a) => !a.startsWith('-')).length > 1,
	chmod: () => true,
};
const dialetoDa = (ferramenta) => (ferramenta === 'PowerShell' ? 'powershell' : 'bash');
// CLIs de pull request e os verbos que publicam.
const CLIS_DE_PR = { gh: ['create', 'merge'], origin: ['create'] };
const OPCOES_DO_GH = { curtasComValor: 'R', longasComValor: ['--repo', '--hostname'] };
// Palavras do shell que abrem um comando e não são o programa.
const PREFIXOS_DO_SHELL = new Set(['if', 'then', 'else', 'elif', 'do', 'while', 'until', '!']);
const PALAVRAS_DO_SHELL = new Set(['fi', 'done', 'esac', 'for', 'foreach', 'in', 'case', 'function', 'try', 'catch', 'finally']);
const NAVEGA = new Set(['cd', 'chdir', 'set-location', 'sl', 'pushd', 'push-location', 'popd', 'pop-location']);
// Subcomandos do git que não mudam a árvore de trabalho. add, stage, rm e mv entram
// aqui porque o próprio segmento já diz se levam código.
const GIT_SEM_ESCRITA = new Set(['status', 'diff', 'log', 'show', 'blame', 'ls-files', 'ls-tree', 'rev-parse', 'branch', 'remote', 'fetch', 'config', 'describe', 'shortlog', 'reflog', 'grep', 'cat-file', 'merge-base', 'tag', 'notes', 'worktree', 'help', 'version', 'var', 'check-ignore', 'check-attr', 'for-each-ref', 'show-ref', 'name-rev', 'count-objects', 'add', 'stage', 'rm', 'mv']);
// Redirecionamento que não grava arquivo do projeto.
const SEM_EFEITO = /^(\d+|&\d+|-|\/dev\/null|nul|\$null)$/i;
const VERBOS_DO_GIT = /(?<![\w-])(commit|merge|cherry-pick|revert|am|push)(?![\w-])/g;
// gh ... pr ... create|merge e origin ... pr ... create, nessa ordem. A primeira ocorrência
// de cada termo basta, e a busca fica linear no tamanho do texto.
function emOrdem(texto, termos) {
	let de = 0;
	for (const termo of termos) {
		const m = termo.exec(texto.slice(de));
		if (!m) return false;
		de += m.index + m[0].length;
	}
	return true;
}
const PR_EM_ORDEM = [[/\bgh\b/, /\bpr\b/, /\b(?:create|merge)\b/], [/\borigin\b/, /\bpr\b/, /\bcreate\b/]];
const pedePrNoTexto = (texto) => PR_EM_ORDEM.some((termos) => emOrdem(texto, termos));
const GRAVA = ['commit', 'cherry-pick', 'revert', 'am'];
const ENVIA = ['merge', 'push', 'pr'];
const REMOTO = ['push', 'pr'];
const FORMATO = /^(?:(?:fixup|squash|amend)! |Merge |Revert ")|^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()]+\))?!?: \S/;
const CORRECAO = /^(?:(?:fixup|squash|amend)! )*fix(?:\([^()]+\))?!?: /;
const PLAYBOOK = path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md');
const SICKO = 'alicerce:comment-sicko';
const MARCA = 'Portão do alicerce';

const PASTA_DE_LOG = /(?:^|[\\/])\.audit[\\/]?$/i;
const NOTA_DE_RETOMADA = /(?:^|[\\/])\.audit[\\/][^\\/]+-resume\.md$/i;
const JSONL_DE_LOG = /(?:^|[\\/])\.audit[\\/][^\\/]+\.jsonl$/i;
const naoLog = (arquivo) => !EH_LOG.test(arquivo) && !PASTA_DE_LOG.test(arquivo) && !NOTA_DE_RETOMADA.test(arquivo) && !JSONL_DE_LOG.test(arquivo);

const evento = {
	mudanca: (ts, arquivo, origem) => ({ tipo: 'mudanca', ts, arquivo, origem }),
	publicacao: (ts, comando) => ({ tipo: 'publicacao', ts, comando }),
	commitDeSubagente: (ts, comando, origem) => ({ tipo: 'commit-de-subagente', ts, comando, origem }),
	revisao: (ts, { id, agente, prompt, model, effort, concluido, leve = false }) => ({ tipo: 'revisao', ts, id, agente, prompt, model, effort, concluido, leve }),
	teste: (ts, passou, raiz) => ({ tipo: 'teste', ts, passou, raiz }),
};
const mudaOProjeto = (e) => e.tipo === 'mudanca' || e.tipo === 'commit-de-subagente';
const temPapelDeRevisao = (prompt) => lePapel(prompt).papel === 'revisao';
const ehRevisor = (e) => e.agente !== SICKO && temPapelDeRevisao(e.prompt) && temEsforcoDoPapel('revisao', e.effort);

// A ação de um comando. verbos: as publicações que o parser confirmou (commit,
// merge, cherry-pick, revert, am, push e pr). brutos: as que só o texto bruto de
// um executor indica. todos: commit com -a. nomeiaCodigo: o comando põe código no
// commit. mensagens: o assunto do primeiro -m de cada commit, ou do heredoc dele.
const nenhuma = () => ({ verbos: new Set(), brutos: new Set(), todos: false, nomeiaCodigo: false, mensagens: [], arquivosDeMensagem: [], pastas: new Set() });
const tem = (acao, verbos) => verbos.some((v) => acao.verbos.has(v) || acao.brutos.has(v));
const publica = (acao) => acao.verbos.size + acao.brutos.size > 0;

function junta(acao, s) {
	for (const v of s.verbos) acao.verbos.add(v);
	for (const v of s.brutos) acao.brutos.add(v);
	acao.todos ||= s.todos;
	acao.nomeiaCodigo ||= s.nomeiaCodigo;
	acao.mensagens.push(...s.mensagens);
	acao.arquivosDeMensagem.push(...s.arquivosDeMensagem);
	for (const p of s.pastas) acao.pastas.add(p);
	return acao;
}

// Primeira linha não vazia: o git tira as linhas em branco do começo da mensagem.
const assunto = (mensagem) => (mensagem.split('\n').find((l) => l.trim()) || '').trimEnd();
// Mensagem montada na hora, por variável ou substituição: o portão não sabe o texto.
const dinamica = (mensagem) => /\$[\w{(]|`/.test(mensagem);
const CAT_DE_HEREDOC = /^\$\(\s*cat\s+<<-?\s*(['"]?)(\w+)\1\r?\n([\s\S]*?)\r?\n\s*\2\s*\)$/;

function mensagemDe(opcoes, corpos) {
	const direta = opcoes.find((o) => o.nome === '-m' || o.nome === '--message')?.valor;
	if (direta !== undefined) {
		const texto = CAT_DE_HEREDOC.exec(direta.trim())?.[3] ?? direta;
		return { mensagens: dinamica(assunto(texto)) ? [] : [assunto(texto)] };
	}
	const arquivo = opcoes.find((o) => o.nome === '-F' || o.nome === '--file')?.valor;
	if (arquivo === '-') return { mensagens: corpos.slice(-1).map(assunto) };
	return { arquivosDeMensagem: arquivo && !dinamica(arquivo) ? [arquivo] : [] };
}

// O caminho como o Node o resolve nesta máquina: ~ vira a pasta do usuário e, no
// Windows, /c/x vira C:\x.
function caminhoLocal(caminho) {
	const semTil = caminho.replace(/^~(?=[\\/]|$)/, os.homedir());
	return process.platform === 'win32' ? semTil.replace(/^[\\/]([a-zA-Z])(?:[\\/]|$)/, (_, letra) => `${letra.toUpperCase()}:\\`) : semTil;
}

function combina(dir, pasta) {
	if (pasta === undefined) return dir;
	const local = caminhoLocal(pasta);
	return dir === undefined || path.isAbsolute(local) ? path.normalize(local) : path.join(dir, local);
}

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

// O texto que o shell roda: um argumento só já é o comando; vários voltam a ser
// uma linha, com aspas onde o parser precisa delas.
const comoComando = (args) => (args.length === 1 ? args[0] : juntaPalavras(args));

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
		if (!/^[-/]/.test(args[i])) return comoComando(args.slice(i));
		const nome = args[i].slice(1).toLowerCase();
		if (nome.startsWith('c') && 'command'.startsWith(nome)) return comoComando(args.slice(i + 1));
		if (nome === 'e' || nome === 'ec' || (nome.startsWith('en') && 'encodedcommand'.startsWith(nome))) return Buffer.from(args[i + 1] || '', 'base64').toString('utf16le');
		if (nome.startsWith('f') && 'file'.startsWith(nome)) return undefined;
		if (PS_COM_VALOR.has(nome)) i++;
	}
	return undefined;
}

function textoDoCmd(args) {
	for (let i = 0; i < args.length; i++) {
		if (/^\/[ckr]$/i.test(args[i])) return comoComando(args.slice(i + 1));
		if (/^\/[ckr]/i.test(args[i])) return comoComando([args[i].slice(2), ...args.slice(i + 1)]);
		if (!args[i].startsWith('/')) return undefined;
	}
	return undefined;
}

const DO_BASH = { texto: textoDoShell, dialeto: 'bash' };
const DO_POWERSHELL = { texto: textoDoPowerShell, dialeto: 'powershell' };
const SHELLS = { sh: DO_BASH, bash: DO_BASH, zsh: DO_BASH, dash: DO_BASH, ksh: DO_BASH, pwsh: DO_POWERSHELL, powershell: DO_POWERSHELL, cmd: { texto: textoDoCmd, dialeto: 'cmd' }, eval: { texto: comoComando, dialeto: 'bash' } };

// O comando que um segmento roda de fato, sem atribuições, palavras do shell e
// embrulhos na frente: as palavras dele; o texto que um shell roda, com o dialeto
// dele; ou o texto bruto, quando só ele decide.
function desembrulha(palavras) {
	let p = palavras;
	for (;;) {
		const inicio = p.findIndex((w) => !/^[A-Za-z_]\w*=/.test(w) && !PREFIXOS_DO_SHELL.has(w));
		p = inicio < 0 ? [] : p.slice(inicio);
		// Atribuição do PowerShell: $r = git push.
		if (/^\$[\w:]+$/.test(p[0] || '') && /^[+-]?=$/.test(p[1] || '')) {
			p = p.slice(2);
			continue;
		}
		const prog = programa(p[0]);
		if (Object.hasOwn(EMBRULHOS, prog)) {
			const o = leAteOComando(p.slice(1), EMBRULHOS[prog]);
			// env -S tem regras próprias de aspas e de escape.
			if (prog === 'env' && o.opcoes.some((x) => x.nome === '-S' || x.nome === '--split-string')) return { bruto: p.join(' ') };
			p = o.resto;
			continue;
		}
		const texto = Object.hasOwn(SHELLS, prog) ? SHELLS[prog].texto(p.slice(1)) : undefined;
		return texto === undefined ? { palavras: p } : { texto, dialeto: SHELLS[prog].dialeto };
	}
}

// git add sem pathspec (via xargs), com pathspec que não é log, ou com opção que pega a árvore toda.
function adicionaCodigo(args) {
	const caminhos = args.filter((a) => !a.startsWith('-'));
	return caminhos.length === 0 || caminhos.some(naoLog) || args.some((a) => /^(--all|--update|--pathspec-from-file)/.test(a) || /^-[^-]*[Au]/.test(a));
}

function bruta(texto) {
	const acao = nenhuma();
	const git = texto.search(/\bgit\b/);
	if (git >= 0) for (const [, verbo] of texto.slice(git).matchAll(VERBOS_DO_GIT)) acao.brutos.add(verbo);
	if (pedePrNoTexto(texto)) acao.brutos.add('pr');
	acao.todos = acao.brutos.has('commit');
	return acao;
}

const aninhado = (texto, dialeto, profundidade, dir) => (profundidade < LIMITE_DE_SHELLS_ANINHADOS ? analisa(texto, dialeto, profundidade + 1, dir) : bruta(texto));

function pedePr(prog, args) {
	const acao = nenhuma();
	const depois = leAteOComando(args, OPCOES_DO_GH).resto;
	if (depois[0] !== 'pr') return acao;
	if (CLIS_DE_PR[prog].includes(leAteOComando(depois.slice(1), OPCOES_DO_GH).resto[0])) acao.verbos.add('pr');
	return acao;
}

// O valor de --allowedTools ou --disallowedTools do claude: regras como `Bash(git:*)`,
// separadas por vírgula ou espaço, sem aspas, barra invertida, $ nem crase no parêntese.
// Ele cita git sem rodar git.
const OPCAO_DE_PERMISSAO = /^--(?:allowed|disallowed)(?:Tools|-tools)$/;
// O nome é de ferramenta: maiúscula no começo (Bash, Read) ou mcp__. Prosa não vira lista.
const REGRA = String.raw`(?:[A-Z]\w*|mcp__[\w-]+)(?:\([^()"'\`$\\]*\))?`;
const LISTA_DE_REGRAS = new RegExp(`^${REGRA}(?:[\\s,]+${REGRA})*$`);
// A palavra j é uma opção que o claude lê como opção: nenhum -- antes, nem palavra que o
// shell expande e pode virar --, e a palavra anterior não é uma opção que pede valor.
// Opção desconhecida sem = conta como que pede valor. As booleanas vêm do `claude --help`.
const BOOLEANAS_DO_CLAUDE = new Set([
	'-p', '--print', '--verbose', '--dangerously-skip-permissions', '-c', '--continue', '--bare', '--strict-mcp-config',
	'--no-session-persistence', '--include-partial-messages', '--include-hook-events', '--fork-session', '--safe-mode',
	'--restricted', '--disable-slash-commands', '--replay-user-messages', '--forward-subagent-text',
	'--allow-dangerously-skip-permissions', '--exclude-dynamic-system-prompt-sections', '--brief', '--ide', '--chrome',
	'--no-chrome', '--allow-account-switch', '--ax-screen-reader',
]);
const EXPANDE = /[$`*?[%]|^[~@]|\{[^}]*(?:,|\.\.)[^}]*\}/;
const podeSerFimDasOpcoes = (w) => w === '--' || (EXPANDE.test(w) && !LISTA_DE_REGRAS.test(w.replace(/^--[\w-]+=/, '')));
const ehOpcaoDoClaude = (p, j) => !p.slice(1, j).some(podeSerFimDasOpcoes) && (j === 1 || !p[j - 1].startsWith('-') || p[j - 1].includes('=') || BOOLEANAS_DO_CLAUDE.has(p[j - 1]));
const ehListaDePermissao = (p, i) => {
	const colada = /^(--[\w-]+)=([^]*)$/.exec(p[i]);
	if (colada) return OPCAO_DE_PERMISSAO.test(colada[1]) && LISTA_DE_REGRAS.test(colada[2]) && ehOpcaoDoClaude(p, i);
	return i > 0 && OPCAO_DE_PERMISSAO.test(p[i - 1]) && LISTA_DE_REGRAS.test(p[i]) && ehOpcaoDoClaude(p, i - 1);
};

// Programa desconhecido: falha fechada, o texto bruto de todas as palavras e corpos decide.
// O shell monta comando de jeitos que uma leitura por palavra não vê: caminho, chaves,
// substituição, heredoc. Só a lista de permissões do claude sai do texto.
function desconhecido(p, corpos) {
	const claude = programa(p[0]) === 'claude';
	return bruta([...p.filter((_, i) => !(claude && ehListaDePermissao(p, i))), ...corpos].join(' '));
}

function doSegmento(seg, profundidade, dir) {
	const alvo = desembrulha(seg.palavras);
	if (alvo.texto !== undefined) return aninhado(alvo.texto, alvo.dialeto, profundidade, dir);
	if (alvo.bruto !== undefined) return bruta([alvo.bruto, ...seg.corpos].join(' '));
	const p = alvo.palavras;
	const prog = programa(p[0]);
	if (!p.length || chamaScriptDoLog(p) || soLe(prog, p.slice(1))) return nenhuma();
	// Shell sem -c lê o comando da entrada: o heredoc e o <<< são comando.
	if (Object.hasOwn(SHELLS, prog)) return seg.corpos.reduce((acao, corpo) => junta(acao, aninhado(corpo, SHELLS[prog].dialeto, profundidade, dir)), bruta(p.join(' ')));
	if (Object.hasOwn(CLIS_DE_PR, prog)) return pedePr(prog, p.slice(1));
	if (prog !== 'git') return desconhecido(p, seg.corpos);
	const git = subcomandoGit(p);
	const acao = nenhuma();
	if (!git) return acao;
	if (git.sub === 'add' || git.sub === 'stage') acao.nomeiaCodigo = adicionaCodigo(git.args);
	if (git.sub === 'rm' || git.sub === 'mv') acao.nomeiaCodigo = true;
	if (!Object.hasOwn(SUBCOMANDOS, git.sub)) return acao;
	const regras = SUBCOMANDOS[git.sub];
	const { opcoes, caminhos } = leOpcoes(git.args, regras);
	if (opcoes.some((o) => regras.isentas.includes(o.nome))) return acao;
	acao.verbos.add(git.sub);
	acao.pastas.add(combina(dir, git.pasta) ?? '.');
	if (git.sub !== 'commit') return acao;
	return {
		...acao,
		todos: opcoes.some((o) => o.nome === '-a' || o.nome === '--all'),
		nomeiaCodigo: caminhos.some(naoLog),
		...mensagemDe(opcoes, seg.corpos),
	};
}

// O segmento muda arquivo do projeto? Na dúvida, sim.
function escreve(seg) {
	if (seg.alvos.some((a) => !SEM_EFEITO.test(a) && naoLog(a))) return true;
	const alvo = desembrulha(seg.palavras);
	if (alvo.palavras === undefined) return true;
	const p = alvo.palavras;
	const prog = programa(p[0]);
	if (!p.length || p[0].startsWith('$') || chamaScriptDoLog(p) || NAVEGA.has(prog) || PALAVRAS_DO_SHELL.has(prog) || Object.hasOwn(CLIS_DE_PR, prog)) return false;
	if (soLe(prog, p.slice(1))) return Object.hasOwn(ESCREVE_COM, prog) && ESCREVE_COM[prog](p.slice(1));
	if (prog !== 'git') return true;
	const git = subcomandoGit(p);
	return Boolean(git) && !GIT_SEM_ESCRITA.has(git.sub) && !Object.hasOwn(SUBCOMANDOS, git.sub);
}

function navega(prog, args, dir, pilha) {
	if (prog === 'popd' || prog === 'pop-location') return pilha.length ? pilha.pop() : dir;
	if (prog === 'pushd' || prog === 'push-location') pilha.push(dir);
	const alvo = args.find((a) => !a.startsWith('-'));
	return alvo === undefined ? dir : combina(dir, alvo);
}

// dialeto: o shell que roda o comando, 'bash', 'powershell' ou 'cmd'.
// dir: a pasta em que o comando começa, relativa à cwd do hook; undefined é a própria cwd.
function analisa(comando, dialeto = 'bash', profundidade = 0, dir = undefined) {
	const lido = le(comando, dialeto);
	// Aspa, escape ou substituição que o leitor não resolve: o texto bruto decide o comando inteiro.
	if (lido.aberta) return bruta(String(comando));
	const acao = nenhuma();
	const pilha = [];
	const abertos = [];
	let anterior = dir;
	let escreveu = false;
	for (const seg of lido.segmentos) {
		// No bash, a pasta volta ao que era quando o subshell fecha. No PowerShell, ( ) não abre subshell.
		if (dialeto === 'bash') {
			while (abertos.length && seg.subshells[abertos.length - 1] !== abertos.at(-1).id) ({ dir, anterior } = abertos.pop());
			for (const id of seg.subshells.slice(abertos.length)) abertos.push({ id, dir, anterior });
		}
		for (const texto of seg.internos) junta(acao, aninhado(texto, dialeto, profundidade, dir));
		const p = desembrulha(seg.palavras).palavras || [];
		const prog = programa(p[0]);
		if (NAVEGA.has(prog)) {
			const destino = p[1] === '-' ? anterior : navega(prog, p.slice(1), dir, pilha);
			anterior = dir;
			dir = destino;
			continue;
		}
		const s = doSegmento(seg, profundidade, dir);
		if (publica(s) && !s.pastas.size) s.pastas.add(dir ?? '.');
		if (tem(s, ['commit'])) s.nomeiaCodigo ||= escreveu;
		junta(acao, s);
		escreveu ||= escreve(seg);
	}
	return acao;
}

function textoDe(conteudo) {
	if (typeof conteudo === 'string') return conteudo;
	return Array.isArray(conteudo) ? conteudo.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('\n') : '';
}

function dentroDe(raiz, arquivo) {
	const rel = path.relative(raiz, arquivo);
	return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// O resultado de cada chamada de ferramenta de um transcript, pelo id.
function resultadosDe(entradas) {
	const resultados = new Map();
	for (const e of entradas) {
		const conteudo = e.type === 'user' ? e.message?.content : undefined;
		if (!Array.isArray(conteudo)) continue;
		for (const b of conteudo) if (b?.type === 'tool_result') resultados.set(b.tool_use_id, { erro: b.is_error === true, texto: textoDe(b.content), noFundo: Boolean(e.toolUseResult?.backgroundTaskId) || /^Command running in background/.test(textoDe(b.content)), ts: Date.parse(e.timestamp) });
	}
	return resultados;
}

// Os ids das chamadas Agent que terminaram. A notificação chega como mensagem do
// usuário ou, com o modelo ocupado, como comando na fila.
function notificadosDe(entradas) {
	const notificados = new Map();
	for (const { id, texto, ts } of avisosDe(entradas)) if (id && !notificados.has(id) && /<status>completed<\/status>/.test(texto)) notificados.set(id, ts);
	return notificados;
}

function avisosDe(entradas) {
	return entradas.flatMap((e) => {
		const texto = e.attachment?.type === 'queued_command' ? textoDe(e.attachment.prompt) : e.type === 'user' ? textoDe(e.message?.content) : '';
		return texto.split('<task-notification>').slice(1).map((aviso) => ({ id: /<tool-use-id>([^<]*)<\/tool-use-id>/.exec(aviso)?.[1], texto: aviso, ts: Date.parse(e.timestamp) }));
	});
}

const SAIDA_DO_AVISO = /exit code (-?\d+)[^<]*<\/summary>/;

function saidasNoFundo(entradas) {
	const saidas = new Map();
	for (const aviso of avisosDe(entradas)) {
		const saida = SAIDA_DO_AVISO.exec(aviso.texto);
		if (aviso.id && saida && !saidas.has(aviso.id)) saidas.set(aviso.id, Number(saida[1]));
	}
	return saidas;
}

// Os códigos de 126 em diante são comando que não rodou ou processo morto, não teste vermelho.
const daSaida = (codigo) => (codigo === 0 ? true : codigo > 0 && codigo < 126 ? false : null);

function passouNoTeste(r, saidaNoFundo) {
	if (!r) return null;
	if (r.noFundo) return saidaNoFundo === undefined ? null : daSaida(saidaNoFundo);
	if (!r.erro) return true;
	const saida = /^(?:Error: )?Exit code (\d+)/.exec(r.texto.trimStart());
	return saida ? daSaida(Number(saida[1])) : null;
}

// O comando não rodou: o portão ou outro hook PreToolUse o negou.
const NAO_RODOU = new RegExp(`^PreToolUse:\\S+ hook error:|${MARCA}`);
function caminhoReal(pasta) {
	try {
		return fs.realpathSync.native(pasta);
	} catch {
		return path.resolve(pasta);
	}
}

const raizDe = (raizes, pasta) => raizes.find((raiz) => path.relative(caminhoReal(raiz), caminhoReal(pasta)) === '');

function comoRodou(entradas) {
	const respostas = entradas.filter((e) => e.type === 'assistant' && /claude-[a-z]+/.test(e.message?.model));
	const valores = (le) => [...new Set(respostas.map(le).filter(Boolean))].join('+');
	return { model: valores((e) => /claude-([a-z]+)/.exec(e.message.model)[1]), effort: valores((e) => e.effort) };
}

// O arquivo repete chamadas, uma cópia sem timestamp: conta cada id uma vez.
// raizes: as worktrees do repositório; a primeira resolve caminho relativo.
// Publicação e commit de subagente entram só quando o parser confirma.
function linhaDoTempo(principal, subagentes, raizes, teste) {
	const notificados = notificadosDe(principal);
	const entradasDe = new Map(subagentes.map((s) => [s.origem, s.entradas]));
	const ateAConclusao = (id, concluido) => (entradasDe.get(id) || []).filter((e) => Date.parse(e.timestamp) <= concluido);
	const chamadas = new Map(principal.flatMap((e) => (Array.isArray(e.message?.content) ? e.message.content : [])).filter((b) => b?.type === 'tool_use').map((b) => [b.id, b]));
	const revisor = (origem) => {
		const b = chamadas.get(origem);
		return b?.name === 'Agent' && b.input?.subagent_type !== SICKO && temPapelDeRevisao(String(b.input?.prompt || ''));
	};
	const noProjeto = (arquivo) => {
		const absoluto = path.resolve(raizes[0], caminhoLocal(arquivo));
		if (!naoLog(absoluto)) return undefined;
		return raizes.filter((raiz) => dentroDe(raiz, absoluto)).map((raiz) => path.relative(raiz, absoluto)).sort((a, b) => a.length - b.length)[0];
	};
	const eventoDe = (b, ts, origem, r, e, noFundo) => {
		const input = b.input || {};
		if (['Edit', 'Write', 'NotebookEdit'].includes(b.name)) {
			const arquivo = noProjeto(String(input.file_path || input.notebook_path || ''));
			return !r?.erro && arquivo ? evento.mudanca(ts, arquivo, origem) : null;
		}
		if (b.name === 'Bash' || b.name === 'PowerShell') {
			const comando = String(input.command || '');
			if (ehOTeste(comando, teste)) {
				const raiz = raizDe(raizes, e.cwd || raizes[0]);
				const passou = passouNoTeste(r, noFundo.get(b.id));
				return !raiz || passou === null ? null : evento.teste(ts, passou, raiz);
			}
			if (!analisa(comando, dialetoDa(b.name)).verbos.size) return null;
			if (origem !== 'principal') return r?.erro || revisor(origem) ? null : evento.commitDeSubagente(ts, comando, origem);
			return r && (!r.erro || !NAO_RODOU.test(r.texto)) ? evento.publicacao(ts, comando) : null;
		}
		if (b.name === 'Agent' && origem === 'principal') {
			const concluido = Boolean(r) && !r.erro && !r.texto.trimStart().startsWith('Async agent launched') ? r.ts : (!r?.erro && notificados.get(b.id)) || null;
			const doAgente = ateAConclusao(b.id, concluido);
			const { model, effort } = comoRodou(doAgente);
			return evento.revisao(ts, { id: b.id, agente: String(input.subagent_type || ''), prompt: String(input.prompt || ''), model: model || String(input.model || ''), effort, concluido, leve: ehLeve(relatorioDe(doAgente)) });
		}
		return null;
	};
	const eventos = [];
	const vistos = new Set();
	const percorre = (entradas, origem) => {
		const resultados = resultadosDe(entradas);
		const noFundo = saidasNoFundo(entradas);
		for (const e of entradas) {
			const ts = Date.parse(e.timestamp);
			if (!Number.isFinite(ts)) continue;
			if (!Array.isArray(e.message?.content)) continue;
			for (const b of e.message.content) {
				if (b?.type !== 'tool_use' || vistos.has(b.id)) continue;
				vistos.add(b.id);
				const novo = eventoDe(b, ts, origem, resultados.get(b.id), e, noFundo);
				if (novo) eventos.push(novo);
			}
		}
	};
	percorre(principal, 'principal');
	for (const { origem, entradas } of subagentes) percorre(entradas, origem);
	return eventos;
}

function correcaoReprovada(eventos) {
	const inicio = eventos.reduce((m, e) => (e.tipo === 'publicacao' && tem(analisa(e.comando), GRAVA) ? Math.max(m, e.ts) : m), -Infinity);
	const concluidos = eventos.filter((e) => e.tipo === 'revisao' && e.concluido && e.ts > inicio);
	const correcoes = concluidos.filter((e) => lePapel(e.prompt).papel === 'correcao');
	const revisoes = concluidos.filter((r) => ehRevisor(r) && correcoes.some((c) => c.concluido <= r.ts));
	const quitada = (grave) => correcoes.some((c) => c.ts >= grave.concluido && revisoes.some((r) => r.leve && r.ts >= c.concluido));
	return revisoes.some((r) => !r.leve && !quitada(r));
}

const ultimo = (eventos, vale) => eventos.reduce((m, e) => (vale(e) ? Math.max(m, e.ts) : m), -Infinity);
const ehLeitura = (e) => e.tipo === 'revisao' && e.concluido && ehRevisor(e) && ['opus', 'fable'].includes(e.model.toLowerCase());
const delegouCorrecao = (e) => e.tipo === 'revisao' && e.concluido && lePapel(e.prompt).papel === 'correcao';

function faltaNaLeitura(janela, arquivos, risco) {
	const mudanca = janela.filter((e) => e.tipo === 'mudanca' && emRisco(e.arquivo, risco)).reduce((m, e) => Math.min(m, e.ts), Infinity);
	if (mudanca === Infinity && !arquivos.some((a) => a === null || emRisco(a, risco))) return false;
	const desde = mudanca === Infinity ? -Infinity : mudanca;
	return risco.length > 0 && !janela.some((e) => ehLeitura(e) && e.ts > desde);
}

// Vale o último resultado na worktree da publicação. O vermelho de uma correção pode
// ter rodado em outra, antes do verde. Ele conta desde a última mudança já publicada,
// porque descreve o estado que a janela corrige.
function faltaNaProva(eventos, { inicio, ultimaMudanca, corrige, raiz }) {
	const testes = eventos.filter((e) => e.tipo === 'teste');
	const daqui = testes.filter((e) => e.raiz === raiz);
	const ultimoVerde = ultimo(daqui, (e) => e.passou);
	const verde = ultimoVerde > Math.max(ultimaMudanca, ultimo(daqui, (e) => !e.passou));
	const publicada = ultimo(eventos, (e) => mudaOProjeto(e) && e.ts <= inicio);
	const vermelho = testes.some((e) => !e.passou && e.ts > publicada && (!verde || e.ts < ultimoVerde));
	return [...(verde ? [] : ['verde']), ...(corrige && !vermelho ? ['vermelho'] : [])];
}

// A decisão, pura. fatos: { indice, arvore, subagentesIlegiveis, prova, raiz }.
// indice são os arquivos de git diff --cached. arvore são os de git diff e os não
// rastreados. Cada um é null quando o git falhou. prova é o que leProva devolve. raiz
// é a worktree da publicação, ou undefined quando a pasta não existe: nenhum teste vale.
function decide(eventos, acao, fatos) {
	// Sem espalhar a lista em Math.max: um transcript longo estoura a pilha.
	const ultimaMudanca = ultimo(eventos, mudaOProjeto);
	const inicio = ultimo(eventos, (e) => e.tipo === 'publicacao' && e.ts < ultimaMudanca);
	const janela = eventos.filter((e) => e.ts > inicio);
	const incerto = fatos.subagentesIlegiveis > 0;
	const mudou = incerto || janela.some(mudaOProjeto);
	const subagenteCommitou = incerto || janela.some((e) => e.tipo === 'commit-de-subagente');
	const temCodigo = (arquivos) => arquivos === null || arquivos.some(naoLog);
	const levaCodigo = acao.nomeiaCodigo || (tem(acao, ['commit']) && (temCodigo(fatos.indice) || (acao.todos && temCodigo(fatos.arvore))));
	const precisa = levaCodigo || (tem(acao, GRAVA) && mudou) || (tem(acao, ENVIA) && subagenteCommitou);
	const { problema, teste, risco } = fatos.prova;
	const corrige = acao.mensagens.some((m) => CORRECAO.test(m)) || janela.some(delegouCorrecao);
	const arquivos = tem(acao, ['commit']) ? [...(fatos.indice ?? [null]), ...(acao.todos || acao.nomeiaCodigo ? (fatos.arvore ?? [null]) : [])] : [];
	const falta = [];
	if (precisa && !teste) falta.push(problema);
	else if (precisa) falta.push(...faltaNaProva(eventos, { inicio, ultimaMudanca, corrige, raiz: fatos.raiz }), ...(faltaNaLeitura(janela, arquivos, risco) ? ['leitura'] : []));
	if (acao.mensagens.some((m) => !FORMATO.test(m))) falta.push('mensagem');
	return falta.length ? { libera: false, falta } : { libera: true };
}

const SETUP = `Peça ao usuário que rode /alicerce:setup. O arquivo ${CONFIG.replace(/\\/g, '/')} na raiz do projeto tem o formato {"teste": "<comando>", "risco": ["<caminho>"]}`;
const PROVA = {
	ausente: () => `o projeto não declara o comando de teste. ${SETUP}`,
	ilegivel: () => `o ${CONFIG} não é um JSON válido. ${SETUP}`,
	comando: () => `o "teste" do ${CONFIG} está vazio ou usa |, ; ou &, que escondem o código de saída. ${SETUP}`,
	risco: () => `o "risco" do ${CONFIG} não é uma lista de caminhos. ${SETUP}`,
	verde: ({ teste }) => `falta o teste verde depois da última mudança. Rode \`${teste}\` na raiz da worktree em que você publica, sozinho no comando: com pipe, cd ou outro comando junto ele não conta`,
	vermelho: ({ teste }) => `falta o teste vermelho da correção. Um commit fix: ou um subagente com Papel: correcao pede uma execução de \`${teste}\` que falha pelo defeito e, depois da correção, uma que passa. Se a correção já está no código, desfaça-a, rode o teste, refaça-a e rode de novo. Se a mudança não corrige comportamento, use outro type`,
	leitura: ({ risco }) => `a mudança toca um caminho de risco (${risco.join(', ')}), e falta a leitura: uma chamada Agent em opus com Papel: revisao, lançada depois da mudança e concluída. É uma só por janela: o achado aceito fecha com teste vermelho e depois verde, sem leitura nova`,
};

function motivo(falta, prova) {
	const partes = falta.filter((f) => Object.hasOwn(PROVA, f)).map((f) => `${PROVA[f](prova)}.`);
	if (partes.length) partes.push(`A janela começa na última publicação aceita desta sessão que teve mudança depois dela. Siga o playbook antes-do-commit, em ${PLAYBOOK}. O usuário pode publicar ele mesmo, fora do portão, com \`! git commit ...\`.`);
	if (falta.includes('mensagem')) {
		partes.push('A mensagem do commit precisa começar com type(scope): subject, com type entre feat, fix, docs, style, refactor, perf, test, build, ci, chore e revert; o scope e o ! são opcionais. Exemplo: fix(hooks): confere o -C do git. Também valem fixup!, squash!, amend!, Merge e Revert ".');
	}
	return `${MARCA}: ${partes.join(' ')}`;
}

const MOTIVO_DO_SUBAGENTE = `${MARCA}: push e PR são do agente principal, depois do playbook antes-do-commit, em ${PLAYBOOK}. Um subagente commita, faz cherry-pick, revert, am e merge local. Devolva ao agente principal o que falta publicar.`;
const MOTIVO_DAS_PASTAS = `${MARCA}: este comando publica em worktrees ou repositórios diferentes, e a prova vale para um só. Faça uma publicação por comando.`;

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

// Os arquivos que o git lista, ou null quando ele falha: o portão não sabe o que entra.
function arquivosDoGit(pasta, args, caminhos = []) {
	try {
		return execFileSync('git', ['-C', pasta, ...args, '-z', '--', ...caminhos], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
	} catch {
		return null;
	}
}

const DIFF = ['diff', '--name-only', '--no-renames'];
const NAO_RASTREADOS = ['ls-files', '--others', '--exclude-standard', '--full-name'];

function arvoreDe(pasta) {
	const mudados = arquivosDoGit(pasta, DIFF);
	const novos = arquivosDoGit(pasta, NAO_RASTREADOS, [':/']);
	return mudados && novos && [...mudados, ...novos];
}

function assuntoDoArquivo(arquivo) {
	try {
		return [assunto(fs.readFileSync(arquivo, 'utf8'))];
	} catch {
		return [];
	}
}

function origemDe(transcript) {
	try {
		return JSON.parse(fs.readFileSync(transcript.replace(/\.jsonl$/, '.meta.json'), 'utf8')).toolUseId || 'subagente';
	} catch {
		return 'subagente';
	}
}

// Os transcripts dos subagentes. Só a pasta ausente quer dizer sessão sem subagentes;
// o que não deu para ler vai em ilegiveis.
function leSubagentes(transcript) {
	const pasta = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents');
	let nomes;
	try {
		nomes = fs.readdirSync(pasta);
	} catch (erro) {
		return { transcripts: [], ilegiveis: erro.code === 'ENOENT' ? [] : [`${pasta}: ${erro.message}`] };
	}
	const transcripts = [];
	const ilegiveis = [];
	for (const nome of nomes.filter((f) => f.endsWith('.jsonl'))) {
		try {
			transcripts.push({ origem: origemDe(path.join(pasta, nome)), entradas: linhasJson(path.join(pasta, nome)) });
		} catch (erro) {
			ilegiveis.push(`${nome}: ${erro.message}`);
		}
	}
	return { transcripts, ilegiveis };
}

// As worktrees do repositório de cwd, lidas uma vez. A primeira é a raiz do projeto.
function raizesDoRepositorio(cwd) {
	const raizes = [raizDoProjeto(cwd)];
	try {
		const saida = execFileSync('git', ['-C', cwd, 'worktree', 'list', '--porcelain'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
		for (const linha of saida.split('\n')) if (linha.startsWith('worktree ')) raizes.push(path.resolve(caminhoLocal(linha.slice('worktree '.length).trim())));
	} catch {
		// Fora de um repositório, só a raiz do projeto.
	}
	return raizes;
}

function reprovouACorrecao(transcript, cwd) {
	return correcaoReprovada(linhaDoTempo(linhasJson(transcript), leSubagentes(transcript).transcripts, raizesDoRepositorio(cwd)));
}

function sai(objeto) {
	if (objeto) process.stdout.write(JSON.stringify(objeto));
	process.exit(0);
}

const nega = (razao, aviso) => ({ ...(aviso ? { systemMessage: aviso } : {}), hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: razao } });

function principal() {
	let entrada;
	try {
		entrada = JSON.parse(fs.readFileSync(0, 'utf8'));
	} catch (erro) {
		sai({ systemMessage: `alicerce portão: entrada ilegível, publicação liberada sem conferir a prova (${erro.message})` });
	}
	if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) sai({ systemMessage: 'alicerce portão: a entrada não é um objeto, publicação liberada sem conferir a prova' });
	try {
		const transcript = entrada.transcript_path;
		const acao = analisa(String(entrada.tool_input?.command || ''), dialetoDa(entrada.tool_name));
		if (!publica(acao)) sai();
		if (entrada.agent_id || (transcript && path.basename(path.dirname(String(transcript))) === 'subagents')) {
			if (tem(acao, REMOTO)) sai(nega(MOTIVO_DO_SUBAGENTE));
			sai();
		}
		let entradas;
		try {
			entradas = linhasJson(transcript);
		} catch (erro) {
			sai({ systemMessage: `alicerce portão: transcript ausente ou ilegível, publicação liberada sem conferir a prova (${erro.message})` });
		}
		const subagentes = leSubagentes(transcript);
		const aviso = subagentes.ilegiveis.length ? `alicerce portão: não deu para ler ${subagentes.ilegiveis.length} transcript(s) de subagente (${subagentes.ilegiveis.join('; ')}); a publicação conta como se eles tivessem mudado o projeto.` : undefined;
		const cwd = entrada.cwd || process.cwd();
		const pastas = [...acao.pastas].map((p) => path.resolve(cwd, p));
		if (new Set(pastas.map((p) => caminhoReal(raizDoProjeto(p)))).size > 1) sai(nega(MOTIVO_DAS_PASTAS));
		const pasta = pastas[0] ?? path.resolve(cwd);
		const existe = fs.existsSync(pasta);
		const raizes = raizesDoRepositorio(existe ? pasta : cwd);
		const prova = leProva(raizes);
		const eventos = linhaDoTempo(entradas, subagentes.transcripts, raizes, prova.teste);
		const fatos = { indice: [], arvore: [], subagentesIlegiveis: subagentes.ilegiveis.length, prova, raiz: existe ? raizes[0] : undefined };
		acao.mensagens.push(...acao.arquivosDeMensagem.flatMap((f) => assuntoDoArquivo(path.resolve(pasta, caminhoLocal(f)))));
		if (tem(acao, ['commit'])) {
			fatos.indice = arquivosDoGit(pasta, [...DIFF, '--cached']);
			if (acao.nomeiaCodigo) fatos.arvore = arvoreDe(pasta);
			else if (acao.todos) fatos.arvore = arquivosDoGit(pasta, DIFF);
		}
		const r = decide(eventos, acao, fatos);
		if (r.libera) sai(aviso && { systemMessage: aviso });
		sai(nega(motivo(r.falta, prova), aviso));
	} catch (erro) {
		sai({ systemMessage: `alicerce portão: a prova desta publicação não foi conferida (${erro.message})` });
	}
}

if (require.main === module) principal();

module.exports = { analisa, linhaDoTempo, decide, correcaoReprovada, reprovouACorrecao, evento, publica, tem };
