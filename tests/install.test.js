// Prova do instalador numa pasta pessoal falsa. Uso: node tests/install.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const INSTALL = path.join(__dirname, '..', 'scripts', 'install.js');
const RAIZ = path.resolve(__dirname, '..').replace(/\\/g, '/');
let falhas = 0;

function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

function roda(home, ...args) {
	const r = spawnSync('node', [INSTALL, '--home', home, ...args], { encoding: 'utf8' });
	return { status: r.status, saida: r.stdout + r.stderr };
}

const casa = () => fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-home-'));
const le = (h, f) => fs.readFileSync(path.join(h, '.claude', f), 'utf8');
const settings = (h) => JSON.parse(le(h, 'settings.json'));
const comandos = (s) => Object.values(s.hooks || {}).flat().flatMap((g) => g.hooks.map((x) => [x.command, ...(x.args || [])].join(' ')));

// Instalação nova.
let h = casa();
let r = roda(h);
espera('nova: sai com 0', String(r.status), '0');
const claude = le(h, 'CLAUDE.md');
espera('nova: CLAUDE.md sem marcador', String(claude.includes('<ALICERCE>')), 'false');
espera('nova: CLAUDE.md aponta para o repositório', String(claude.includes(`${RAIZ}/worker.md`)), 'true');
espera('nova: três skills', String(['technical-writing', 'no-comments', 'show-me-your-work'].every((s) => fs.existsSync(path.join(h, '.claude', 'skills', s, 'SKILL.md')))), 'true');
espera('nova: dois agentes', String(['comment-sicko.md', 'technical-writer.md'].every((a) => fs.existsSync(path.join(h, '.claude', 'agents', a)))), 'true');
let s = settings(h);
espera('nova: eventos de hook', Object.keys(s.hooks).sort().join(','), 'PostToolUse,PreToolUse,SessionStart,Stop');
espera('nova: cinco handlers do repositório', String(comandos(s).filter((c) => c.includes(`${RAIZ}/hooks/`)).length), '5');
espera('nova: permissão de leitura, repositório fora da pasta pessoal', JSON.stringify(s.permissions.allow), JSON.stringify([`Read(${RAIZ}/**)`]));
espera('nova: --check igual', String(roda(h, '--check').status), '0');

// Idempotência.
const antes = le(h, 'settings.json');
r = roda(h);
espera('de novo: nada a mudar', r.saida.trim(), 'nada a mudar');
espera('de novo: settings igual', String(le(h, 'settings.json') === antes), 'true');

// Divergência.
fs.appendFileSync(path.join(h, '.claude', 'skills', 'no-comments', 'SKILL.md'), '\nmudança local\n');
r = roda(h, '--check');
espera('drift: --check sai com 1', String(r.status), '1');
espera('drift: nomeia o arquivo', String(r.saida.includes(path.join('skills', 'no-comments', 'SKILL.md'))), 'true');
roda(h);
espera('drift: instalar de novo corrige', String(roda(h, '--check').status), '0');
fs.rmSync(h, { recursive: true, force: true });

// Settings que já existe: mantém o que não é do alicerce e troca a instalação antiga.
h = casa();
fs.mkdirSync(path.join(h, '.claude'));
fs.writeFileSync(path.join(h, '.claude', 'settings.json'), JSON.stringify({
	model: 'opus',
	hooks: {
		PreToolUse: [
			{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node', args: ['C:/x/meu-hook.js'] }] },
			{ matcher: 'Edit|Write|Bash|PowerShell', hooks: [{ type: 'command', command: 'node', args: ['C:/Users/fulano/.claude/alicerce/hooks/guard.js'] }] },
		],
		Notification: [{ hooks: [{ type: 'command', command: 'beep' }] }],
	},
	permissions: { deny: ['Read(.env)'], allow: ['Bash(ls)', 'Read(~/.claude/alicerce/**)', `Read(${RAIZ}/**)`] },
}));
roda(h);
s = settings(h);
espera('existente: model mantido', s.model, 'opus');
espera('existente: hook alheio mantido', String(comandos(s).includes('node C:/x/meu-hook.js')), 'true');
espera('existente: Notification mantido', String(comandos(s).includes('beep')), 'true');
espera('existente: guard antigo removido', String(comandos(s).some((c) => c.includes('fulano'))), 'false');
espera('existente: um guard só', String(comandos(s).filter((c) => c.endsWith('/hooks/guard.js')).length), '1');
espera('existente: deny mantido', JSON.stringify(s.permissions.deny), '["Read(.env)"]');
espera('existente: allow sem duplicar a regra do alicerce', JSON.stringify(s.permissions.allow), JSON.stringify(['Bash(ls)', `Read(${RAIZ}/**)`]));
espera('existente: cópia do settings anterior', String(fs.existsSync(path.join(h, '.claude', 'settings.json.antes-do-alicerce'))), 'true');
fs.rmSync(h, { recursive: true, force: true });

// Repositório dentro da pasta pessoal: a regra de leitura usa ~/.
const homeDoRepo = path.resolve(__dirname, '..', '..', '..');
const relativo = path.relative(homeDoRepo, path.resolve(__dirname, '..')).replace(/\\/g, '/');
h = casa();
fs.mkdirSync(path.join(h, '.claude'));
spawnSync('node', [INSTALL, '--home', h, '--home-do-repo', homeDoRepo], { encoding: 'utf8' });
espera('home: regra com ~/', JSON.stringify(settings(h).permissions.allow), JSON.stringify([`Read(~/${relativo}/**)`]));
fs.rmSync(h, { recursive: true, force: true });

// CLAUDE.md alheio: recusa sem --force.
h = casa();
fs.mkdirSync(path.join(h, '.claude'));
fs.writeFileSync(path.join(h, '.claude', 'CLAUDE.md'), '# Minhas regras\n');
r = roda(h);
espera('alheio: sai com 2', String(r.status), '2');
espera('alheio: CLAUDE.md intacto', le(h, 'CLAUDE.md'), '# Minhas regras\n');
r = roda(h, '--force');
espera('alheio --force: instala', String(le(h, 'CLAUDE.md').startsWith('# Alicerce de engenharia')), 'true');
espera('alheio --force: guarda o anterior', le(h, 'CLAUDE.md.antes-do-alicerce'), '# Minhas regras\n');
fs.rmSync(h, { recursive: true, force: true });

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
