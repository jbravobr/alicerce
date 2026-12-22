// Prova da migração da instalação por script (v2) para o plugin, numa pasta
// pessoal falsa. Uso: node tests/install.test.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const INSTALL = path.join(__dirname, '..', 'scripts', 'install.js');
const REPO = path.resolve(__dirname, '..');
let falhas = 0;

function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

const roda = (home, ...args) => {
	const r = spawnSync('node', [INSTALL, '--home', home, ...args], { encoding: 'utf8' });
	return { status: r.status, saida: r.stdout + r.stderr };
};
const casa = () => {
	const h = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-home-'));
	fs.mkdirSync(path.join(h, '.claude'));
	return h;
};
const em = (h, f) => path.join(h, '.claude', f);
const le = (h, f) => fs.readFileSync(em(h, f), 'utf8');
const existe = (h, f) => fs.existsSync(em(h, f));
const comandos = (s) => Object.values(s.hooks || {}).flat().flatMap((g) => g.hooks.map((x) => [x.command, ...(x.args || [])].join(' ')));

// Uma instalação da v2: CLAUDE.md, skills, agentes e hooks no settings.json.
function v2(h, { skillMexida = false } = {}) {
	fs.writeFileSync(em(h, 'CLAUDE.md'), '# Alicerce de engenharia\n\nregras\n');
	for (const s of ['technical-writing', 'no-comments']) {
		fs.mkdirSync(em(h, path.join('skills', s)), { recursive: true });
		fs.copyFileSync(path.join(REPO, 'skills', s, 'SKILL.md'), em(h, path.join('skills', s, 'SKILL.md')));
	}
	if (skillMexida) fs.appendFileSync(em(h, 'skills/no-comments/SKILL.md'), '\nmudança local\n');
	fs.mkdirSync(em(h, 'agents'));
	for (const a of ['technical-writer', 'comment-sicko']) fs.copyFileSync(path.join(REPO, 'agents', `${a}.md`), em(h, path.join('agents', `${a}.md`)));
	fs.writeFileSync(em(h, 'agents/general-purpose.md'), '---\nname: general-purpose\n---\nmeu\n');
	const hook = (arq) => ({ type: 'command', command: 'node', args: [`C:/Users/fulano/.claude/alicerce/hooks/${arq}`] });
	fs.writeFileSync(em(h, 'settings.json'), JSON.stringify({
		model: 'opus',
		hooks: {
			SessionStart: [{ matcher: 'startup|clear', hooks: [hook('session-start.js')] }],
			PreToolUse: [
				{ matcher: 'Edit|Write|Bash|PowerShell|Agent', hooks: [hook('guard.js')] },
				{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node', args: ['C:/x/meu-hook.js'] }] },
			],
			PostToolUse: [{ matcher: 'Bash|PowerShell', hooks: [hook('integrity.js')] }],
			Stop: [{ hooks: [hook('stop.js')] }],
		},
		permissions: { allow: ['Bash(ls)', 'Read(~/.claude/alicerce/**)'], deny: ['Read(.env)'] },
	}, null, 2));
}

// Skill da v2 que o plugin não traz mais: não há com o que comparar, então fica e o usuário é avisado.
{
	const antiga = casa();
	fs.mkdirSync(em(antiga, 'skills/show-me-your-work'), { recursive: true });
	fs.writeFileSync(em(antiga, 'skills/show-me-your-work/SKILL.md'), 'x\n');
	const { saida } = roda(antiga, '--migrar-para-plugin');
	espera('migra: skill que saiu do plugin fica, com aviso', String(existe(antiga, 'skills/show-me-your-work') && saida.includes('show-me-your-work está diferente')), 'true');
	fs.rmSync(antiga, { recursive: true, force: true });
}

// Migração de uma v2 completa.
let h = casa();
v2(h);
espera('check antes: acusa a v2', String(roda(h, '--check-plugin').status), '1');
let r = roda(h, '--migrar-para-plugin');
espera('migra: sai com 0', String(r.status), '0');
let s = JSON.parse(le(h, 'settings.json'));
espera('migra: nenhum hook do alicerce', String(comandos(s).some((c) => c.includes('/alicerce/hooks/'))), 'false');
espera('migra: hook alheio mantido', String(comandos(s).includes('node C:/x/meu-hook.js')), 'true');
espera('migra: eventos vazios saem', Object.keys(s.hooks).join(','), 'PreToolUse');
espera('migra: model mantido', s.model, 'opus');
espera('migra: regra de leitura do alicerce sai', JSON.stringify(s.permissions.allow), '["Bash(ls)"]');
espera('migra: deny mantido', JSON.stringify(s.permissions.deny), '["Read(.env)"]');
espera('migra: settings anterior guardado', String(existe(h, 'settings.json.antes-do-plugin')), 'true');
espera('migra: CLAUDE.md do alicerce renomeado', `${existe(h, 'CLAUDE.md')}/${existe(h, 'CLAUDE.md.antes-do-plugin')}`, 'false/true');
espera('migra: skills iguais apagadas', String(['technical-writing', 'no-comments'].some((x) => existe(h, path.join('skills', x)))), 'false');
espera('migra: agentes iguais apagados', String(['technical-writer', 'comment-sicko'].some((x) => existe(h, path.join('agents', `${x}.md`)))), 'false');
espera('migra: agente alheio mantido', String(existe(h, 'agents/general-purpose.md')), 'true');
espera('check depois: limpo', String(roda(h, '--check-plugin').status), '0');
r = roda(h, '--migrar-para-plugin');
espera('migra de novo: nada a mudar', `${r.status}:${/nada a migrar/.test(r.saida)}`, '0:true');
fs.rmSync(h, { recursive: true, force: true });

// Skill mexida à mão e CLAUDE.md alheio ficam, com aviso.
h = casa();
v2(h, { skillMexida: true });
fs.writeFileSync(em(h, 'CLAUDE.md'), '# Minhas regras\n');
r = roda(h, '--migrar-para-plugin');
espera('mexida: sai com 0', String(r.status), '0');
espera('mexida: skill diferente mantida', String(existe(h, 'skills/no-comments/SKILL.md')), 'true');
espera('mexida: avisa a skill', String(/no-comments.*diferente/.test(r.saida)), 'true');
espera('alheio: CLAUDE.md mantido', le(h, 'CLAUDE.md'), '# Minhas regras\n');
r = roda(h, '--check-plugin');
espera('mexida: check acusa a skill que sobrou', `${r.status}:${/no-comments/.test(r.saida)}`, '1:true');
fs.rmSync(h, { recursive: true, force: true });

// --permissao: a leitura dos arquivos do plugin (playbooks), que um plugin não declara.
h = casa();
fs.writeFileSync(em(h, 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }));
r = roda(h, '--permissao');
s = JSON.parse(le(h, 'settings.json'));
const regraEsperada = `Read(${REPO.replace(/\\/g, '/')}/**)`;
espera('permissao: sai com 0', String(r.status), '0');
espera('permissao: regra da raiz do plugin somada', JSON.stringify(s.permissions.allow), JSON.stringify(['Bash(ls)', regraEsperada]));
roda(h, '--permissao');
espera('permissao: de novo, sem duplicar', String(JSON.parse(le(h, 'settings.json')).permissions.allow.length), '2');
espera('permissao: check-plugin não acusa a regra do plugin', String(roda(h, '--check-plugin').status), '0');
fs.rmSync(h, { recursive: true, force: true });
// No cache de plugins, a regra cobre todas as versões instaladas.
const { regraDeLeitura } = require(INSTALL.replace(/install\.js$/, 'permissao.js'));
espera('permissao: no cache vale para todas as versões', regraDeLeitura('C:\\Users\\x\\.claude\\plugins\\cache\\alicerce\\alicerce\\3.0.0', 'C:\\Users\\x'), 'Read(~/.claude/plugins/cache/alicerce/**)');
espera('permissao: dentro da pasta pessoal usa ~', regraDeLeitura('C:\\Users\\x\\.claude\\alicerce', 'C:\\Users\\x'), 'Read(~/.claude/alicerce/**)');
espera('permissao: fora da pasta pessoal usa o caminho', regraDeLeitura('D:\\repos\\alicerce', 'C:\\Users\\x'), 'Read(D:/repos/alicerce/**)');

// Com CLAUDE_CONFIG_DIR, a configuração fica lá, não em ~/.claude.
const config = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-config-'));
fs.writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ permissions: { allow: [] } }));
const comConfig = spawnSync('node', [INSTALL, '--permissao'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: config } });
espera('CLAUDE_CONFIG_DIR: grava no settings de lá', `${comConfig.status}:${JSON.parse(fs.readFileSync(path.join(config, 'settings.json'), 'utf8')).permissions.allow.length}`, '0:1');
fs.rmSync(config, { recursive: true, force: true });

// Pasta pessoal sem nada do alicerce.
h = casa();
espera('vazia: check limpo', String(roda(h, '--check-plugin').status), '0');
espera('vazia: migra sem erro', `${roda(h, '--migrar-para-plugin').status}`, '0');
espera('sem modo: uso e saída 2', String(roda(h).status), '2');
fs.rmSync(h, { recursive: true, force: true });

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
