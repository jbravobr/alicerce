// Migra a instalação por script (v2) para o plugin alicerce, ou confere que
// nada da v2 sobrou fora do plugin. Desde a v3, o plugin entrega regras, skills,
// agentes e hooks; uma cópia da v2 que sobra roda em dobro com o plugin.
// Uso:
//   node scripts/install.js --migrar-para-plugin   tira a v2 de ~/.claude
//   node scripts/install.js --check-plugin         sai com 1 e nomeia o que sobrou
//   node scripts/install.js --permissao            soma a regra de leitura do plugin (scripts/permissao.js)
//   --home D                                       usa D no lugar da pasta pessoal (testes)
// Antes de mudar um arquivo, guarda a versão anterior com o sufixo .antes-do-plugin.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { regraDeLeitura } = require('./permissao');

const REPO = path.resolve(__dirname, '..');
const MARCA = '# Alicerce de engenharia';
const SKILLS = ['technical-writing', 'no-comments', 'show-me-your-work'];
const AGENTES = ['technical-writer', 'comment-sicko'];

function argumento(nome) {
	const i = process.argv.indexOf(nome);
	return i > 0 ? process.argv[i + 1] : null;
}
const HOME = path.resolve(argumento('--home') || os.homedir());
// A pasta de configuração do Claude Code: CLAUDE_CONFIG_DIR, quando definida e sem --home.
const CLAUDE = !argumento('--home') && process.env.CLAUDE_CONFIG_DIR ? path.resolve(process.env.CLAUDE_CONFIG_DIR) : path.join(HOME, '.claude');
const MIGRAR = process.argv.includes('--migrar-para-plugin');
const CHECAR = process.argv.includes('--check-plugin');
const PERMISSAO = process.argv.includes('--permissao');
if (!MIGRAR && !CHECAR && !PERMISSAO) {
	console.error('uso: node scripts/install.js --migrar-para-plugin | --check-plugin | --permissao [--home D]');
	process.exit(2);
}

const le = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null);
const REGRA = regraDeLeitura(REPO, HOME);

if (PERMISSAO) {
	const arquivo = path.join(CLAUDE, 'settings.json');
	const texto = le(arquivo);
	const s = JSON.parse(texto || '{}');
	s.permissions = s.permissions || {};
	const allow = s.permissions.allow || [];
	if (allow.includes(REGRA)) {
		console.log(`já existe: ${REGRA}`);
		process.exit(0);
	}
	if (texto !== null) fs.writeFileSync(`${arquivo}.antes-do-plugin`, texto);
	s.permissions.allow = [...allow, REGRA];
	fs.mkdirSync(CLAUDE, { recursive: true });
	fs.writeFileSync(arquivo, `${JSON.stringify(s, null, 2)}\n`);
	console.log(`somada: ${REGRA}`);
	process.exit(0);
}

// Um hook é da v2 quando o comando aponta para alicerce/hooks/ fora do cache de plugins.
function ehDaV2(hook) {
	const texto = [hook.command, ...(hook.args || [])].join(' ').replace(/\\/g, '/').toLowerCase();
	return /\/alicerce\/hooks\//.test(texto) && !texto.includes('/plugins/cache/') && !texto.includes('${claude_plugin_root}');
}
// A regra de leitura da v2, a menos que seja a mesma que o plugin usa.
const regraDaV2 = (r) => /^Read\(.*alicerce\/\*\*\)$/i.test(r) && !/plugins\/cache/i.test(r) && r !== REGRA;

// O que sobrou da v2, como lista de achados: { tipo, alvo, acao }.
function achados() {
	const lista = [];
	const claude = le(path.join(CLAUDE, 'CLAUDE.md'));
	if (claude !== null && claude.startsWith(MARCA)) lista.push({ tipo: 'claude', alvo: 'CLAUDE.md' });
	for (const s of SKILLS) {
		const f = path.join(CLAUDE, 'skills', s, 'SKILL.md');
		const atual = le(f);
		if (atual === null) continue;
		lista.push({ tipo: 'skill', alvo: path.join('skills', s), igual: atual === le(path.join(REPO, 'skills', s, 'SKILL.md')) });
	}
	for (const a of AGENTES) {
		const f = path.join(CLAUDE, 'agents', `${a}.md`);
		const atual = le(f);
		if (atual === null) continue;
		lista.push({ tipo: 'agente', alvo: path.join('agents', `${a}.md`), igual: atual === le(path.join(REPO, 'agents', `${a}.md`)) });
	}
	const settings = JSON.parse(le(path.join(CLAUDE, 'settings.json')) || '{}');
	const hooks = Object.values(settings.hooks || {}).flat().flatMap((g) => g.hooks || []).filter(ehDaV2);
	const regras = (settings.permissions?.allow || []).filter(regraDaV2);
	if (hooks.length || regras.length) lista.push({ tipo: 'settings', alvo: 'settings.json', hooks: hooks.length, regras: regras.length });
	return lista;
}

const sobra = achados();

if (CHECAR) {
	if (sobra.length) {
		console.log(`sobrou da v2: ${sobra.map((a) => a.alvo).join(', ')}`);
		process.exit(1);
	}
	console.log('nada da v2 fora do plugin');
	process.exit(0);
}

if (!sobra.length) {
	console.log('nada a migrar');
	process.exit(0);
}

const feito = [];
const avisos = [];
for (const a of sobra) {
	const alvo = path.join(CLAUDE, a.alvo);
	if (a.tipo === 'claude') {
		fs.renameSync(alvo, `${alvo}.antes-do-plugin`);
		feito.push('CLAUDE.md renomeado para CLAUDE.md.antes-do-plugin');
	} else if (a.tipo === 'skill' || a.tipo === 'agente') {
		if (a.igual) {
			fs.rmSync(alvo, { recursive: true, force: true });
			feito.push(`${a.alvo} apagado`);
		} else avisos.push(`${a.alvo} está diferente do plugin e ficou; compare e apague à mão`);
	} else if (a.tipo === 'settings') {
		const texto = le(alvo);
		const s = JSON.parse(texto);
		fs.writeFileSync(`${alvo}.antes-do-plugin`, texto);
		for (const evento of Object.keys(s.hooks || {})) {
			s.hooks[evento] = s.hooks[evento].map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !ehDaV2(h)) })).filter((g) => g.hooks.length);
			if (!s.hooks[evento].length) delete s.hooks[evento];
		}
		if (s.permissions?.allow) s.permissions.allow = s.permissions.allow.filter((r) => !regraDaV2(r));
		fs.writeFileSync(alvo, `${JSON.stringify(s, null, 2)}\n`);
		feito.push(`settings.json sem ${a.hooks} hooks e ${a.regras} regras da v2`);
	}
}
for (const f of feito) console.log(f);
for (const a of avisos) console.log(`aviso: ${a}`);
