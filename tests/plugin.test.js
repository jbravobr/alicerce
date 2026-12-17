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
espera('hooks.json: eventos', Object.keys(hooks).sort().join(','), 'PostToolUse,PreCompact,PreToolUse,SessionStart,Stop,SubagentStart,SubagentStop');
const citados = Object.values(hooks).flat().flatMap((g) => (g.hooks || []).flatMap((h) => [h.command, ...(h.args || [])])).filter((s) => String(s).includes('${CLAUDE_PLUGIN_ROOT}'));
const faltando = citados.filter((s) => !fs.existsSync(s.replace('${CLAUDE_PLUGIN_ROOT}', RAIZ)));
espera('hooks.json: arquivos citados existem', `${citados.length - faltando.length}/${citados.length}${faltando.length ? ` faltam ${faltando}` : ''}`, `${citados.length}/${citados.length}`);
espera('hooks.json: nenhum caminho absoluto fixo', String(JSON.stringify(hooks).includes(':/') || JSON.stringify(hooks).includes('/Users/')), 'false');

const temRelatorio = (evento, matcher) => String((hooks[evento] || []).some((g) => g.matcher === matcher && JSON.stringify(g.hooks).includes('/hooks/relatorio.js')));
espera('hooks.json: relatorio.js na SubagentHandback', temRelatorio('PreToolUse', 'SubagentHandback'), 'true');
espera('hooks.json: relatorio.js no SubagentStop', temRelatorio('SubagentStop', undefined), 'true');

for (const p of ['subagente-1', 'subagente-2', 'subagente-3']) espera(`hooks.json: ${p} no SubagentStart`, String((hooks.SubagentStart || []).some((g) => g.hooks.some((h) => JSON.stringify(h).includes('/hooks/regras.js') && h.args.includes(p)))), 'true');

// Regras: cada parte cabe no teto de 10.000 caracteres por saída de hook.
const REGRAS = path.join(RAIZ, 'hooks', 'regras.js');
function regras(parte, evento) {
	const r = spawnSync('node', [REGRAS, parte], { input: JSON.stringify({ hook_event_name: evento, session_id: 's' }), encoding: 'utf8', env: { ...process.env, CLAUDE_PLUGIN_ROOT: RAIZ } });
	if (r.status !== 0) return { texto: '', bruto: r.stderr };
	if (evento === 'SubagentStart') {
		try {
			return { texto: JSON.parse(r.stdout).hookSpecificOutput.additionalContext, bruto: r.stdout };
		} catch {
			return { texto: '', bruto: r.stdout };
		}
	}
	return { texto: r.stdout, bruto: r.stdout };
}
const partes = {
	'sessao-1': regras('sessao-1', 'SessionStart'),
	'sessao-2': regras('sessao-2', 'SessionStart'),
	'subagente-1': regras('subagente-1', 'SubagentStart'),
	'subagente-2': regras('subagente-2', 'SubagentStart'),
	'subagente-3': regras('subagente-3', 'SubagentStart'),
};
for (const [nome, { texto, bruto }] of Object.entries(partes)) {
	espera(`regras ${nome}: tem texto`, String(texto.length > 500), 'true');
	espera(`regras ${nome}: saída até 10.000`, String(bruto.length <= 10000), 'true');
	espera(`regras ${nome}: sem marcador`, String(texto.includes('<ALICERCE>')), 'false');
}
espera('regras subagente-3: traz o formato do achado', String(partes['subagente-3'].texto.includes('### Achado 1:')), 'true');
// A raiz do plugin entra no texto a cada <ALICERCE>; com uma raiz longa, como a do
// cache numa pasta pessoal de nome comprido, cada parte ainda cabe no teto.
const RAIZ_LONGA = 250;
for (const [nome, { bruto }] of Object.entries(partes)) {
	const vezes = bruto.split(RAIZ.replace(/\\/g, '/')).length - 1;
	const comRaizLonga = bruto.length + vezes * (RAIZ_LONGA - RAIZ.length);
	espera(`regras ${nome}: cabe no teto com raiz de ${RAIZ_LONGA} caracteres`, String(comRaizLonga <= 10000), 'true');
}
espera('subagente-2 traz o worker.md', String(partes['subagente-2'].texto.includes('Você trabalha para o operador')), 'true');
espera('SubagentStart com hookEventName', String(partes['subagente-1'].bruto.includes('"hookEventName":"SubagentStart"')), 'true');

// Toda seção do CLAUDE.md da v2 aparece em exatamente uma parte de sessão.
// As seções de `git show 1f19703:instalacao/CLAUDE.md`, fixas para o teste não depender do histórico.
const secoes = ['## Inegociáveis', '## Princípios', '## Autonomia', '## Subagentes', '## Resposta', '## Playbooks', '## Registro de decisões'];
const sessao = partes['sessao-1'].texto + '\n' + partes['sessao-2'].texto;
const fora = secoes.filter((s) => sessao.split(s).length - 1 !== 1);
espera(`regras: as ${secoes.length} seções da v2, uma vez cada`, fora.join(' | ') || 'todas', 'todas');
const semCr = (t) => t.replace(/\r\n/g, '\n');
let esperado = semCr(fs.readFileSync(path.join(__dirname, 'gabarito-claude-v2.md'), 'utf8'));
esperado = esperado.replace(
	'- Ao iniciar qualquer agente → a primeira linha do kickoff é `Leia <ALICERCE>/worker.md antes de qualquer outra coisa.` O resto do kickoff traz só o objetivo e a tarefa.',
	'- Ao iniciar qualquer agente → o kickoff traz `Papel: <papel>` na primeira linha e depois só o objetivo e a tarefa. O hook de início de subagente entrega a ele o `worker.md` e estas regras.',
);
for (const n of ['technical-writer', 'comment-sicko']) esperado = esperado.split('`' + n + '`').join('`alicerce:' + n + '`');
for (const n of ['technical-writing', 'no-comments', 'show-me-your-work']) esperado = esperado.split('**' + n + '**').join('**alicerce:' + n + '**');
esperado = esperado.replace(
	'Abra com o objetivo cada brief de subagente, cada `## Por quê` de PR e o relatório final.',
	'Abra cada brief de subagente com `Papel: <papel>` e traga o objetivo logo depois. Abra com o objetivo cada corpo de commit, cada `## Por quê` de PR e o relatório final.',
);
esperado = esperado.replace(
	'- Antes de revisão → skill **alicerce:no-comments**.',
	'- Antes de toda publicação do agente principal (commit, merge, cherry-pick, revert, am, push ou PR) → playbook **Antes do commit**. Um hook nega código sem o teste do projeto verde depois da última mudança.\n- Escrever código → teste, código, resultado. A falha do teste decide a próxima ação, não uma rodada de análise.',
);
esperado = esperado.replace('**Fable é exceção.** Roda fora de painel só quando', '**Fable é exceção.** Roda só quando');
esperado = esperado.replace('| Abrir um PR | `opening-a-pr` |', '| Antes do commit | `antes-do-commit` |\n| Abrir um PR | `opening-a-pr` |');
esperado = esperado.replace(
	'Não comece a próxima correção antes de a premissa estar escrita e testada.',
	'Não comece a próxima correção antes de a premissa estar escrita e testada.\n\n**Codifique a lição na estrutura** (Encode Lessons in Structure). Aplique quando for repetir uma instrução ou quando uma correção voltar. Codifique a regra em hook, lint, teste ou script, não em mais texto. Se a correção é estrutural, use só ela. A instrução é o sintoma. Se a lição pede julgamento, destaque a instrução e dê um exemplo do erro.',
);
esperado = esperado.replace(
	'e faça commit dele só quando a trilha precisar ser auditável depois.',
	'e faça commit dele só quando a trilha precisar ser auditável depois. Ao escrever, mudar ou manter um teste, verifique o que o usuário do código observa. Assim o teste falha quando o comportamento quebra e continua passando quando só o interno muda. Um teste que continua passando quando você quebra o comportamento não prova nada.',
);
esperado = esperado.replace(
	'Diga isso ao relatar.',
	'Diga isso ao relatar.\n\n**Leitura de risco.** Leia o diff com um subagente só quando ele toca um caminho de `risco` do `.claude/alicerce.json`: uma chamada em `opus` com `Papel: revisao`, uma vez por janela de publicação. O achado aceito fecha com um teste que falha e depois passa, não com outra leitura. Achado baixo vira linha `open`.',
);
esperado = esperado.replace(
	'Uma pendência é uma linha com `result` igual a `open`. Ela fecha com uma linha nova.',
	'Uma pendência é uma linha com `result` igual a `open`. Use `open` só para pendência real, não para escopo em andamento. A pendência fecha com uma linha nova que cita o `ts` completo dela na coluna `evidence`. Para adiar uma pendência, grave uma linha que cita o `ts` dela, diz para quando e tem `result` igual a `adiada`. O hook de parada devolve o turno uma vez com a lista das pendências desta sessão que nenhuma linha posterior cita.',
);
esperado = esperado.replace('e modelo explícito por papel, com `model` e `effort`.', 'e `model` explícito: `opus`, salvo regra de papel abaixo. O `alicerce:technical-writer` roda sempre em `sonnet`, e o hook define esse valor.');
esperado = esperado.replace(
	/- Código, prosa e julgamento:[^\n]*\n- Edição mecânica trivial:[^\n]*\n- Painéis diversos[^\n]*/,
	() =>
		'**Papel e esforço.** A primeira linha de todo prompt de `Agent` é `Papel: <papel>`. O hook define o `effort` pela tabela e ignora o valor passado. Nenhum papel roda acima de `xhigh`. Verificação usa sempre `verificacao`. Dois tipos de agente ficam presos a um papel: `alicerce:comment-sicko` roda com `revisao` e `alicerce:technical-writer` roda com `prosa`. O hook nega outro papel nesses tipos.\n\n' +
		'| Papel | Quando | `effort` |\n| --- | --- | --- |\n' +
		'| `desenho` | Fase nova, código novo, concorrência, máquina de estados. | `xhigh` |\n' +
		'| `diagnostico` | Causa raiz, mecanismo. | `xhigh` |\n' +
		'| `prosa` | Documentação, inclusive o `alicerce:technical-writer`. | `xhigh` |\n' +
		'| `correcao` | Corrigir achados. Veja **Modelo da correção**. | `high` |\n' +
		'| `localizacao` | Onde está X, quem chama Y, mapear. | `high` |\n' +
		'| `mecanica` | Edição trivial, renomeação. | `high` |\n' +
		'| `verificacao` | Conferir o trabalho: rodar a checagem, ler o valor real. Inclui o subagente vigia da **Execução autônoma**. | `high` |\n' +
		'| `revisao` | A leitura de risco, `alicerce:comment-sicko` e a auditoria da trilha da **alicerce:show-me-your-work**. | `high` |',
);
esperado = esperado.replace(
	/\*\*Ajuste o modelo ao trabalho\.\*\*[^\n]*/,
	() =>
		'**Modelo da correção.** O brief de `correcao` copia os achados do revisor, com o título `### Achado` e os seis campos. O hook define o modelo e ignora o pedido: `sonnet` com `medium` quando todo achado traz a correção e o teste, ou `opus` com `high` quando algum está em aberto ou a revisão reprovou a última correção.\n\n**Escala.** Só `correcao` escala, e só depois de duas rodadas que falharam no mesmo gate. Cada uma grava uma linha no log com `result` igual a `falhou` e o gate na `phase`. Na segunda linha do prompt, ponha `Escala: <motivo>` com os dois `ts`. O hook sobe o `effort` para `xhigh`. Ele nega a `Escala:` sem as duas linhas nas últimas 24 horas ou com o gate já verde, e a chamada `Agent` sem `Papel:` conhecido ou com `model` fora da política.',
);
const porSecao = (t) => Object.fromEntries(t.split(/\n(?=#{1,2} )/).filter((s) => s.startsWith('## ')).map((s) => [s.split('\n')[0], s.trim()]));
const atual = porSecao(semCr(fs.readFileSync(path.join(RAIZ, 'regras', 'sessao-1.md'), 'utf8') + '\n' + fs.readFileSync(path.join(RAIZ, 'regras', 'sessao-2.md'), 'utf8')));
const doGabarito = porSecao(esperado);
const diferentes = Object.keys(doGabarito).filter((k) => doGabarito[k] !== atual[k]);
espera('regras: texto de cada seção igual ao da v2 com as mudanças do plano', diferentes.join(' | ') || 'todas iguais', 'todas iguais');
espera('regras: sem a linha de kickoff', String(/primeira linha do kickoff/.test(sessao)), 'false');
const { PAPEIS } = require(path.join(RAIZ, 'hooks', 'papeis.js'));
const textoSessao2 = semCr(fs.readFileSync(path.join(RAIZ, 'regras', 'sessao-2.md'), 'utf8'));
const daTabela = [...textoSessao2.matchAll(/^\| `(\w+)` \|.*\| `(\w+)` \|$/gm)].map((m) => `${m[1]}=${m[2]}`);
espera('regras: tabela de papéis igual à de hooks/papeis.js', daTabela.join(' '), Object.entries(PAPEIS).map(([p, { effort }]) => `${p}=${effort}`).join(' '));
espera('regras: papel que escala igual ao de hooks/papeis.js', (/Só `(\w+)` escala/.exec(textoSessao2) || [])[1], Object.keys(PAPEIS).filter((p) => PAPEIS[p].escala).join(','));
const { MODELO_DO_TIPO } = require(path.join(RAIZ, 'hooks', 'papeis.js'));
for (const [tipo, model] of Object.entries(MODELO_DO_TIPO)) {
	const frontmatter = semCr(fs.readFileSync(path.join(RAIZ, 'agents', `${tipo.split(':')[1]}.md`), 'utf8'));
	espera(`agente ${tipo}: model do frontmatter igual ao de hooks/papeis.js`, (/^model: (\w+)$/m.exec(frontmatter) || [])[1], model);
}
espera('regras: comandos apontam para a raiz do plugin', String(sessao.includes(`${RAIZ.replace(/\\/g, '/')}/scripts/log.js`)), 'true');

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
espera('skills na raiz do plugin', String(['technical-writing', 'no-comments', 'show-me-your-work', 'retomar', 'travar', 'raio-de-impacto'].every((s) => fs.existsSync(path.join(RAIZ, 'skills', s, 'SKILL.md')))), 'true');
const alcance = (s) => {
	const arquivo = path.join(RAIZ, 'skills', s, 'SKILL.md');
	if (!fs.existsSync(arquivo)) return 'ausente';
	return /^disable-model-invocation: true\r?$/m.test(fs.readFileSync(arquivo, 'utf8').split(/^---\r?$/m)[1] || '') ? 'usuario' : 'modelo';
};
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
// O diretório de plugins grava o ícone na primeira submissão: PNG quadrado de 512 a 2048 px.
const icone = (() => {
	try {
		const b = fs.readFileSync(path.join(RAIZ, '.claude-plugin', 'icon.png'));
		if (b.toString('latin1', 1, 4) !== 'PNG') return 'não é PNG';
		const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
		return w === h && w >= 512 && w <= 2048 ? 'ok' : `${w}x${h}`;
	} catch {
		return 'ausente';
	}
})();
espera('ícone do plugin: PNG quadrado de 512 a 2048 px', icone, 'ok');
// Com export-ignore ou export-subst, o arquivo que o diretório valida difere do que o usuário instala.
const exportRegras = fs.existsSync(path.join(RAIZ, '.gitattributes')) && /\bexport-(ignore|subst)\b/.test(fs.readFileSync(path.join(RAIZ, '.gitattributes'), 'utf8'));
espera('.gitattributes sem export-ignore nem export-subst', String(exportRegras), 'false');
espera('marketplace.json: descrição',String(Boolean(mkt?.description || mkt?.metadata?.description)), 'true');

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
