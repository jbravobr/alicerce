// Prova da estrutura do plugin. Uso: node tests/plugin.test.js

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}
const json = (rel) => {
	try {
		return JSON.parse(fs.readFileSync(path.join(RAIZ, rel), 'utf8'));
	} catch {
		return null;
	}
};

// Manifestos.
const plugin = json('.claude-plugin/plugin.json');
espera('plugin.json: nome', plugin?.name, 'alicerce');
espera('plugin.json: versão semver', String(/^\d+\.\d+\.\d+$/.test(plugin?.version || '')), 'true');
const mkt = json('.claude-plugin/marketplace.json');
espera('marketplace.json: nome', mkt?.name, 'alicerce');
espera('marketplace.json: plugin na raiz', JSON.stringify((mkt?.plugins || []).map((p) => [p.name, p.source])), JSON.stringify([['alicerce', './']]));

// Hooks: todo arquivo citado existe, e os eventos são os do plano.
const hooks = json('hooks/hooks.json')?.hooks || {};
espera('hooks.json: eventos', Object.keys(hooks).sort().join(','), 'PreCompact,PreToolUse,SessionStart,SubagentStart');
const citados = Object.values(hooks).flat().flatMap((g) => (g.hooks || []).flatMap((h) => [h.command, ...(h.args || [])])).filter((s) => String(s).includes('${CLAUDE_PLUGIN_ROOT}'));
const faltando = citados.filter((s) => !fs.existsSync(s.replace('${CLAUDE_PLUGIN_ROOT}', RAIZ)));
espera('hooks.json: arquivos citados existem', `${citados.length - faltando.length}/${citados.length}${faltando.length ? ` faltam ${faltando}` : ''}`, `${citados.length}/${citados.length}`);
espera('hooks.json: nenhum caminho absoluto fixo', String(JSON.stringify(hooks).includes(':/') || JSON.stringify(hooks).includes('/Users/')), 'false');

// Regras: curtas, porque entram em toda sessão e em todo subagente.
const TETO = 2500;
function regras(evento) {
	const { stdout } = spawnSync('node', [path.join(RAIZ, 'hooks', 'regras.js')], { input: JSON.stringify({ hook_event_name: evento }), encoding: 'utf8' });
	const saida = JSON.parse(stdout).hookSpecificOutput;
	espera(`regras ${evento}: hookEventName`, saida?.hookEventName, evento);
	return saida?.additionalContext ?? '';
}
const sessao = regras('SessionStart');
const subagente = regras('SubagentStart');
const semCr = (t) => t.replace(/\r\n/g, '\n');
espera(`regras: até ${TETO} caracteres`, String(sessao.length > 500 && sessao.length <= TETO), 'true');
espera('regras: sem marcador', String((sessao + subagente).includes('<ALICERCE>')), 'false');
espera('regras do subagente: worker.md e regras', String(subagente.includes('Você trabalha para o operador') && subagente.includes(sessao.trim())), 'true');
espera('regras do subagente: a suíte completa é do principal', String(subagente.includes('A regra **Prove antes do commit**, abaixo, é do agente principal.')), 'true');
espera('regras: pausa antes do que não se desfaz', String(/deploy.*deleção de dados/.test(sessao)), 'true');
const REMOVIDAS = /seção Subagentes|hook escolhe o modelo|hook define|papeis\.js|show-me-your-work|Grave no log uma linha|hook de parada|com o papel `/;
const textosDoPlugin = ['playbooks', 'skills', 'agents', 'regras'].flatMap((d) => fs.readdirSync(path.join(RAIZ, d), { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => path.join(d, f)));
const comSobra = [...textosDoPlugin, 'worker.md', 'LICENSE-MIT', '.claude-plugin/plugin.json'].filter((f) => REMOVIDAS.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')));
espera('textos sem peça removida', comSobra.join(', ') || 'nenhum', 'nenhum');
// O A/B mede o texto do braço principios: a sessão recebe o mesmo texto.
const medidas = semCr(fs.readFileSync(path.join(RAIZ, 'tests', 'ab', 'bracos', 'principios', 'regras.md'), 'utf8')).split('\n').filter((l) => l.startsWith('- '));
espera('regras: cada princípio medido no A/B', medidas.filter((l) => !semCr(sessao).includes(l)).join(' | ') || 'todos', 'todos');
const indice = [...sessao.matchAll(/^\| .* \| `([\w-]+)` \|/gm)].map((m) => m[1]).sort().join();
espera('regras: o índice cita cada playbook que existe', indice, fs.readdirSync(path.join(RAIZ, 'playbooks')).map((f) => f.replace(/\.md$/, '')).sort().join());
const principios = fs.readFileSync(path.join(RAIZ, 'playbooks', 'principios.md'), 'utf8');
const citadosNosPlaybooks = fs.readdirSync(path.join(RAIZ, 'playbooks')).flatMap((f) => [...fs.readFileSync(path.join(RAIZ, 'playbooks', f), 'utf8').matchAll(/princípio \*\*([^*]+)\*\*/g)].map((m) => m[1]));
espera('playbooks: todo princípio citado existe', citadosNosPlaybooks.filter((n) => !principios.includes(`**${n}**`)).join(', ') || 'todos', 'todos');

// Agentes do plugin são citados com o prefixo do plugin.
const textos = ['regras', 'skills', 'agents'].flatMap((d) => {
	const lista = [];
	(function anda(p) {
		if (!fs.existsSync(p)) return;
		for (const e of fs.readdirSync(p, { withFileTypes: true })) {
			const f = path.join(p, e.name);
			if (e.isDirectory()) anda(f);
			else if (f.endsWith('.md')) lista.push(f);
		}
	})(path.join(RAIZ, d));
	return lista;
}).concat(path.join(RAIZ, 'worker.md'));
const semPrefixo = textos.filter((f) => /(?<!alicerce:)`(technical-writer|comment-sicko)`/.test(fs.readFileSync(f, 'utf8')));
espera('agentes citados com prefixo alicerce:', semPrefixo.map((f) => path.relative(RAIZ, f)).join(', ') || 'todos', 'todos');
// O plugin não tem CLAUDE.md: os textos apontam para as regras do alicerce.
const citamClaudeMd = textos.filter((f) => /`CLAUDE\.md`/.test(fs.readFileSync(f, 'utf8')));
espera('textos sem referência ao CLAUDE.md', citamClaudeMd.map((f) => path.relative(RAIZ, f)).join(', ') || 'nenhum', 'nenhum');
espera('skills na raiz do plugin', String(['technical-writing', 'no-comments', 'retomar', 'travar', 'raio-de-impacto'].every((s) => fs.existsSync(path.join(RAIZ, 'skills', s, 'SKILL.md')))), 'true');
const alcance = (s) => {
	const arquivo = path.join(RAIZ, 'skills', s, 'SKILL.md');
	if (!fs.existsSync(arquivo)) return 'ausente';
	return /^disable-model-invocation: true\r?$/m.test(fs.readFileSync(arquivo, 'utf8').split(/^---\r?$/m)[1] || '') ? 'usuario' : 'modelo';
};
const setup = fs.readFileSync(path.join(RAIZ, 'skills', 'setup', 'SKILL.md'), 'utf8');
espera('o setup cita cada campo da configuração', ['lint', 'semLint', 'teste', 'focado', 'semTeste', 'risco', 'revisao', 'aceite', 'semAceite'].filter((c) => !setup.includes(`\`${c}\``)).join(', ') || 'todos', 'todos');
for (const s of ['retomar', 'travar']) espera(`${s} só roda quando o usuário chama`, alcance(s), 'usuario');
const agentes = new Set(fs.readdirSync(path.join(RAIZ, 'agents')).map((f) => f.replace(/\.md$/, '')));
const mandadas = [...new Set([...['playbooks', 'regras'].flatMap((d) => fs.readdirSync(path.join(RAIZ, d)).map((f) => fs.readFileSync(path.join(RAIZ, d, f), 'utf8'))).join('\n').matchAll(/(?:\*\*|`)alicerce:([\w-]+)(?:\*\*|`)/g)].map((m) => m[1]))].filter((s) => !agentes.has(s)).sort();
espera(`skills que playbook ou regra manda rodar estão ao alcance do modelo (${mandadas.join(', ')})`, mandadas.filter((s) => alcance(s) !== 'modelo').join(', ') || 'todas', 'todas');
espera('agentes na raiz do plugin', String(['technical-writer', 'comment-sicko'].every((a) => fs.existsSync(path.join(RAIZ, 'agents', `${a}.md`)))), 'true');
// Aspa aberta sem fechar no frontmatter faz o YAML falhar, e a skill ou o agente carrega sem metadados.
const comFrontmatter = [
	...fs.readdirSync(path.join(RAIZ, 'skills')).map((s) => path.join(RAIZ, 'skills', s, 'SKILL.md')),
	...fs.readdirSync(path.join(RAIZ, 'agents')).map((a) => path.join(RAIZ, 'agents', a)),
].filter((f) => fs.existsSync(f));
const aspaAberta = comFrontmatter.filter((f) => (semCr(fs.readFileSync(f, 'utf8')).split(/^---$/m)[1] || '').split('\n').some((l) => /^[\w-]+: (["']).*$/.test(l) && !/^[\w-]+: (["']).*\1$/.test(l)));
espera('frontmatter sem aspa aberta', aspaAberta.map((f) => path.relative(RAIZ, f)).join(', ') || 'nenhum', 'nenhum');

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
