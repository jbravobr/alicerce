// A prova por conteúdo. Quando a suíte começa, a árvore de trabalho vira uma tree do
// git, e o registro dela fica em .git/alicerce/provas, comum a todas as worktrees.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// O git apaga objetos soltos depois de duas semanas.
const VALIDADE = 14 * 24 * 60 * 60 * 1000;
const PROVAS_COMPARADAS = 20;
const TETO_DOS_NAO_RASTREADOS = 50 * 1024 * 1024;

function git(raiz, args, env = {}) {
	try {
		return execFileSync('git', ['-C', raiz, ...args], { encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ...env } });
	} catch {
		return null;
	}
}

const lista = (saida) => (saida === null ? null : saida.split('\0').filter(Boolean));

function pastaDasProvas(raiz) {
	const comum = git(raiz, ['rev-parse', '--git-common-dir']);
	return comum && path.join(path.resolve(raiz, comum.trim()), 'alicerce', 'provas');
}

// Um repositório ou uma worktree aninhada termina em barra.
const semRastreio = (raiz) => lista(git(raiz, ['ls-files', '--others', '--exclude-standard', '--full-name', '-z', '--', ':/'])) ?? [];

function tamanho(arquivo) {
	try {
		return fs.lstatSync(arquivo).size;
	} catch {
		return 0;
	}
}

// A tree dos arquivos de trabalho, rastreados ou não, sem os ignorados e sem os
// repositórios aninhados. O índice do usuário fica intacto: o git add roda numa cópia
// dele. null quando o git falha ou quando os não rastreados passam do teto.
function arvoreDeTrabalho(raiz) {
	const indice = git(raiz, ['rev-parse', '--git-path', 'index']);
	if (!indice) return null;
	const novos = semRastreio(raiz);
	const aninhados = novos.filter((a) => a.endsWith('/')).map((a) => `:(top,exclude,literal)${a.slice(0, -1)}`);
	if (novos.reduce((soma, a) => soma + tamanho(path.join(raiz, a)), 0) > TETO_DOS_NAO_RASTREADOS) return null;
	const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-indice-'));
	try {
		const copia = path.join(pasta, 'index');
		const original = path.resolve(raiz, indice.trim());
		if (fs.existsSync(original)) {
			const { atime, mtime } = fs.statSync(original);
			fs.copyFileSync(original, copia);
			// O git relê o arquivo mudado no mesmo segundo do índice, e decide isso pela hora do índice.
			fs.utimesSync(copia, atime, mtime);
		}
		const env = { GIT_INDEX_FILE: copia };
		if (git(raiz, ['-c', 'core.safecrlf=false', 'add', '-A', '--', ':/', ...aninhados], env) === null) return null;
		return git(raiz, ['write-tree'], env)?.trim() || null;
	} finally {
		fs.rmSync(pasta, { recursive: true, force: true });
	}
}

const arvoreDe = (raiz, ref) => git(raiz, ['rev-parse', '--verify', '--quiet', `${ref}^{tree}`])?.trim() || null;

const arvoreDoHead = (raiz) => arvoreDe(raiz, 'HEAD');

// A tree que o merge de uma branch criaria, ou null com conflito. O merge-tree com
// --write-tree só existe desde o git 2.38; o merge que só avança a branch não precisa dele.
function arvoreDoMerge(raiz, ref) {
	if (git(raiz, ['merge-base', '--is-ancestor', 'HEAD', ref]) !== null) return arvoreDe(raiz, ref);
	return git(raiz, ['merge-tree', '--write-tree', 'HEAD', ref])?.split('\n')[0].trim() || null;
}

const branchAtual = (raiz) => git(raiz, ['symbolic-ref', '--short', 'HEAD'])?.trim();

// O push sem ref leva a branch atual, salvo com uma destas configurações.
const pushConfigurado = (raiz) => /^(?:push\.default (?:matching|nothing)|remote\..*\.(?:push|mirror)(?: |$))/m.test(git(raiz, ['config', '--get-regexp', '^(push\\.default|remote\\..*\\.(push|mirror))$']) ?? '');

const mergeConfigurado = (raiz) => git(raiz, ['config', '--get-regexp', '^branch\\..*\\.mergeoptions$']) !== null;

// Os arquivos que diferem entre duas trees, ou null quando o git já apagou uma delas.
const diferencas = (raiz, a, b) => (a === b ? [] : lista(git(raiz, ['diff-tree', '-r', '-z', '--name-only', '--no-renames', a, b])));

function registra(raiz, prova) {
	const pasta = pastaDasProvas(raiz);
	const arvore = pasta && arvoreDeTrabalho(raiz);
	if (!arvore) return;
	fs.mkdirSync(pasta, { recursive: true });
	for (const nome of fs.readdirSync(pasta)) {
		const arquivo = path.join(pasta, nome);
		if (Date.now() - fs.statSync(arquivo).mtimeMs > VALIDADE) fs.rmSync(arquivo, { force: true });
	}
	fs.writeFileSync(path.join(pasta, `${prova.id.replace(/[^\w-]/g, '_')}.json`), JSON.stringify({ ...prova, raiz, arvore }));
}

function leProvas(raiz, comando) {
	const pasta = pastaDasProvas(raiz);
	if (!pasta || !fs.existsSync(pasta)) return [];
	return fs.readdirSync(pasta).flatMap((nome) => {
		try {
			const prova = JSON.parse(fs.readFileSync(path.join(pasta, nome), 'utf8'));
			return prova.comando === comando && /^[0-9a-f]{40,64}$/.test(prova.arvore) ? [prova] : [];
		} catch {
			return [];
		}
	}).sort((a, b) => b.ts - a.ts).slice(0, PROVAS_COMPARADAS);
}

module.exports = { arvoreDeTrabalho, arvoreDoMerge, arvoreDoHead, branchAtual, pushConfigurado, mergeConfigurado, diferencas, semRastreio, registra, leProvas };
