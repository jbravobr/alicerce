// Instala o alicerce na pasta do Claude Code a partir deste repositório.
// Uso:
//   node scripts/install.js            instala
//   node scripts/install.js --check    só confere se o instalado é igual ao repositório
//   node scripts/install.js --home D   usa D no lugar da pasta pessoal (testes)
//   node scripts/install.js --home-do-repo D   pasta que ~ representa (testes)
//   node scripts/install.js --force    substitui um CLAUDE.md que não é do alicerce
//
// O repositório fica onde está: os arquivos instalados apontam para ele pelo
// caminho absoluto, no lugar do marcador <ALICERCE>. A instalação copia o
// CLAUDE.md, as skills e os agentes, e junta ao settings.json os hooks e a
// permissão de leitura, sem duplicar e sem tocar no resto. Antes de mudar um
// arquivo que já existe, guarda uma cópia com o sufixo .antes-do-alicerce.

const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const MODELO = path.join(REPO, 'instalacao');
const MARCA = '# Alicerce de engenharia';

function argumento(nome) {
	const i = process.argv.indexOf(nome);
	return i > 0 ? process.argv[i + 1] : null;
}

const HOME = path.resolve(argumento('--home') || os.homedir());
// A pasta que ~ representa nas regras de permissão. Nos testes, a pasta pessoal falsa.
const HOME_DO_REPO = path.resolve(argumento('--home-do-repo') || HOME);
const CLAUDE = path.join(HOME, '.claude');
const CHECK = process.argv.includes('--check');
const FORCE = process.argv.includes('--force');
const RAIZ = REPO.replace(/\\/g, '/');

const renderiza = (texto) => texto.split('<ALICERCE>').join(RAIZ);

// Arquivos de texto: destino relativo à pasta do Claude Code e origem no modelo.
function arquivos() {
	const lista = [['CLAUDE.md', 'CLAUDE.md']];
	for (const pasta of ['skills', 'agents']) {
		(function anda(rel) {
			for (const e of fs.readdirSync(path.join(MODELO, rel), { withFileTypes: true })) {
				const r = path.join(rel, e.name);
				if (e.isDirectory()) anda(r);
				else lista.push([r, r]);
			}
		})(pasta);
	}
	return lista;
}

// Um hook é do alicerce quando o comando aponta para hooks/ deste repositório
// ou de uma instalação antiga em .claude/alicerce.
function ehDoAlicerce(hook) {
	const texto = [hook.command, ...(hook.args || [])].join(' ').replace(/\\/g, '/').toLowerCase();
	return texto.includes(`${RAIZ.toLowerCase()}/hooks/`) || texto.includes('/.claude/alicerce/hooks/');
}

function settingsJuntado(atual) {
	const modelo = JSON.parse(renderiza(fs.readFileSync(path.join(MODELO, 'settings.json'), 'utf8')));
	const novo = JSON.parse(JSON.stringify(atual));
	novo.hooks = novo.hooks || {};
	for (const evento of Object.keys(novo.hooks)) {
		novo.hooks[evento] = novo.hooks[evento]
			.map((grupo) => ({ ...grupo, hooks: (grupo.hooks || []).filter((h) => !ehDoAlicerce(h)) }))
			.filter((grupo) => grupo.hooks.length > 0);
		if (novo.hooks[evento].length === 0) delete novo.hooks[evento];
	}
	for (const [evento, grupos] of Object.entries(modelo.hooks)) {
		novo.hooks[evento] = [...(novo.hooks[evento] || []), ...grupos];
	}
	// A regra de leitura do repositório usa ~/ quando ele fica na pasta pessoal.
	const rel = path.relative(HOME_DO_REPO, REPO).replace(/\\/g, '/');
	const naPessoal = rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
	const regra = naPessoal ? `Read(~/${rel}/**)` : `Read(${RAIZ}/**)`;
	const antigas = new Set([`Read(~/.claude/alicerce/**)`, `Read(${RAIZ}/**)`, `Read(~/${rel}/**)`].map((r) => r.toLowerCase()));
	novo.permissions = novo.permissions || {};
	const allow = (novo.permissions.allow || []).filter((r) => !antigas.has(r.toLowerCase()));
	novo.permissions.allow = [...allow, regra];
	return novo;
}

function le(arquivo) {
	return fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : null;
}

function grava(destino, conteudo) {
	const antes = le(destino);
	if (antes === conteudo) return false;
	if (antes !== null) fs.writeFileSync(`${destino}.antes-do-alicerce`, antes);
	fs.mkdirSync(path.dirname(destino), { recursive: true });
	fs.writeFileSync(destino, conteudo);
	return true;
}

const divergencias = [];
const mudados = [];

for (const [destino, origem] of arquivos()) {
	const alvo = path.join(CLAUDE, destino);
	const conteudo = renderiza(fs.readFileSync(path.join(MODELO, origem), 'utf8'));
	const atual = le(alvo);
	if (atual === conteudo) continue;
	if (CHECK) {
		divergencias.push(destino);
		continue;
	}
	if (destino === 'CLAUDE.md' && atual !== null && !atual.startsWith(MARCA) && !FORCE) {
		console.error(`${alvo} já existe e não é do alicerce. Junte as seções à mão, ou rode de novo com --force (o atual fica em CLAUDE.md.antes-do-alicerce).`);
		process.exit(2);
	}
	grava(alvo, conteudo);
	mudados.push(destino);
}

const caminhoSettings = path.join(CLAUDE, 'settings.json');
const settingsAtual = JSON.parse(le(caminhoSettings) || '{}');
const settingsNovo = settingsJuntado(settingsAtual);
const textoSettings = `${JSON.stringify(settingsNovo, null, 2)}\n`;
if (JSON.stringify(settingsAtual) !== JSON.stringify(settingsNovo)) {
	if (CHECK) divergencias.push('settings.json');
	else {
		grava(caminhoSettings, textoSettings);
		mudados.push('settings.json');
	}
}

if (CHECK) {
	if (divergencias.length) {
		console.log(`diverge do repositório: ${divergencias.join(', ')}`);
		process.exit(1);
	}
	console.log('instalação igual ao repositório');
	process.exit(0);
}
console.log(mudados.length ? `instalado: ${mudados.join(', ')}` : 'nada a mudar');
