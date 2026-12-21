const path = require('path');

const HOOKS = path.resolve(__dirname, '..', 'hooks');
const { leRelatorio, faltasDoRelatorio, ehLeve, temCorrecaoFechada } = require(path.join(HOOKS, 'achado.js'));
const { analisa, decide, correcaoReprovada, evento } = require(path.join(HOOKS, 'portao.js'));

const CASOS = 5000;
const SEMENTE = Number(process.env.ALICERCE_SEMENTE) || 12345;
let estado = SEMENTE;
const sorteia = (n) => ((estado = (Math.imul(estado, 1103515245) + 12345) >>> 0), (estado >>> 8) % n);
const um = (lista) => lista[sorteia(lista.length)];
const varios = (n, cria) => Array.from({ length: n }, (_, i) => cria(i));

const CRASES = '`'.repeat(3);
const GRAVIDADES = ['baixa', 'média', 'alta'];
const pior = (achados) => GRAVIDADES[Math.max(...achados.map((a) => GRAVIDADES.indexOf(a.gravidade)))];
const citacao = () => um(['`return a + b`', '`npm test`', '**`npm test`**', 'troque `x` por `y`', 'rode `t.js` e compare', `\n${CRASES}js\nsoma(1)\n${CRASES}`, `${CRASES}\nsoma(1)\n${CRASES}`]);
const prosa = () => um(['refaça a fila, p.ex. com uma trava', 'reescreva o serviço em Node.js', 'separe as camadas', 'os casos acima', 'veja example.com']);
const semValor = () => um(['em aberto', '(em aberto)', '**em aberto**', '`em aberto`', 'nenhum', '`nenhum`', 'nenhuma', 'a definir', 'pendente', 'não há', 'N/A', '—']);
const saida = () => um([citacao(), 'imprimiu 1, esperado 2', 'trava', `\n${CRASES}\nGravidade: alta\n${CRASES}`]);
const decora = (nome) => um([`- ${nome}:`, `- **${nome}:**`, `* **${nome}**:`, `${nome}:`]);
const cria = () => ({ saida: saida(), correcao: citacao(), teste: citacao(), gravidade: um(GRAVIDADES) });
const TITULOS_ERRADOS = [(i) => `**Achado ${i}: y**`, (i) => `### ${i}. y`, (i) => `### Defeito ${i}`, (i) => `- Achado ${i}: y`];
const escreve = (achados) => achados.map((a, i) => [
	(a.titulo || ((n) => `### Achado ${n}: y`))(i + 1),
	...[['Local', 'a.js:1'], ['Comando', '`node t.js`'], ['Saída', a.saida], ['Correção', a.correcao], ['Teste', a.teste], ['Gravidade', a.gravidade]].map(([nome, valor]) => `${decora(nome)} ${valor}`),
].join('\n')).join('\n\n');
const relatorio = (achados, ultima = pior(achados)) => `${escreve(achados)}\n\nGravidade: ${ultima}`;
const trocaUm = (achados, muda) => {
	const alvo = sorteia(achados.length);
	return achados.map((a, i) => (i === alvo ? { ...a, ...muda(a) } : a));
};
const T = (min) => Date.parse('2026-03-01T10:00:00Z') + min * 60e3;

const PROVA = { teste: 'npm test', risco: ['hooks'] };
const COMUM = { mudanca: 'src/a.js', risco: 'hooks/a.js' };
const leitura = (ts, i) => evento.revisao(ts, { id: `l${i}`, agente: 'general-purpose', prompt: 'Papel: revisao\nx', model: 'opus', concluido: ts + 1 });
const correcaoDelegada = (ts, i) => evento.revisao(ts, { id: `c${i}`, agente: 'general-purpose', prompt: 'Papel: correcao\nx', model: 'sonnet', concluido: ts + 1 });
const PASSOS = {
	mudanca: (ts) => evento.mudanca(ts, COMUM.mudanca, 'principal'),
	risco: (ts) => evento.mudanca(ts, COMUM.risco, 'principal'),
	commitDeSubagente: (ts) => evento.commitDeSubagente(ts, 'git commit -m "feat: b"', 'a1'),
	verde: (ts) => evento.teste(ts, true),
	vermelho: (ts) => evento.teste(ts, false),
	publicacao: (ts) => evento.publicacao(ts, 'git commit -m "feat: x"'),
	leitura,
	correcaoDelegada,
};
const MUDAM = ['mudanca', 'risco', 'commitDeSubagente'];
const AVALIADO = ['propriedade', 'mutacao'].map((tipo) => evento.avaliacao(T(1000), tipo, true));
const sequencia = (nomes) => [...AVALIADO, ...nomes.map((nome, i) => PASSOS[nome](T(i), i))];
const passos = (n, entre = Object.keys(PASSOS)) => varios(sorteia(n), () => um(entre));
const sem = (...fora) => Object.keys(PASSOS).filter((nome) => !fora.includes(nome));
const julga = (nomes, mensagem = 'feat: x', prova = PROVA) => decide(sequencia(nomes), analisa(`git commit -m "${mensagem}"`), { indice: ['src/a.js'], arvore: [], prova });
const falta = (r, qual) => !r.libera && r.falta.includes(qual);

const VERBOS = ['commit -m x', 'push', 'push origin main', 'merge x', 'cherry-pick a', 'revert a', 'am p'];
const GITS = ['git', 'git.exe', 'git.cmd', '/usr/bin/git', 'C:/Git/cmd/git.exe'];
const LANCADORES = ['xargs', 'xargs -I {}', 'parallel', 'npx foo', 'nohup', 'timeout 5', 'ssh h', 'meu-script --'];
const OPCOES_GIT = ['', '-C x ', '--no-pager ', '-c a=b ', '--config-env a=B '];
const PALAVRAS_SOLTAS = ['--allowedTools "Bash(git:*)"', '--allowedTools="Bash(git:*)"', '--disallowedTools "Bash(git push:*),Read"', '--tool=gitlab', '"github"', '"o push do botão"', '"faça o commit"', '"merge as listas"', '-p', '"revert"'];
const publicou = (c) => { const a = analisa(c, 'bash'); return a.verbos.size + a.brutos.size > 0; };
const PR_BRUTO_ANTIGO = /\bgh\b[\s\S]*?\bpr\b[\s\S]*?\b(?:create|merge)\b|\borigin\b[\s\S]*?\bpr\b[\s\S]*?\bcreate\b/;
const textoDePr = () => `'${varios(1 + sorteia(8), () => um(['gh', 'pr', 'create', 'merge', 'origin', 'x', 'ghpr', 'pre', 'é']) + um([' ', '', '-', '_', '\n', 'é', '.'])).join('')}`;

const { doDiff, desligados } = require(path.join(HOOKS, 'desligado.js'));
const MARCADORES = ["it.skip('x', () => {", "  test.only('x')", 'xit("x", () => {})', '@pytest.mark.skip', '\tt.Skip("x")', '  @Disabled', '#[ignore]', '@smoke @wip', "test.describe.skip('x', () => {", "it.skipIf(ci)('x', () => {"];
const NORMAIS = ["it('x', () => {", '  expect(a).toBe(1);', '});', 'def test_x():', "\tconst d = '+ it.skip(x)';", '// it.skip é proibido aqui', ''];
const ARQUIVOS_DE_TESTE = ['tests/a.test.js', 'src/a.spec.ts', 'test_a.py', 'a_test.go', 'src/ATest.java', 'features/a.feature'];
const linhaDeTeste = () => um(sorteia(2) ? MARCADORES : NORMAIS);
const embaralha = (lista) => {
	const copia = [...lista];
	for (let i = copia.length - 1; i > 0; i--) {
		const j = sorteia(i + 1);
		[copia[i], copia[j]] = [copia[j], copia[i]];
	}
	return copia;
};
const diffDe = (arquivo, menos, mais) => [`diff --git a/${arquivo} b/${arquivo}`, `--- a/${arquivo}`, `+++ b/${arquivo}`, '@@ -1 +1 @@', ...menos.map((l) => `-${l}`), ...mais.map((l) => `+${l}`)].join('\n');

const PROVA_COM_ACEITE = { ...PROVA, focado: ['npx vitest run'], aceite: ['features'] };
const SEM_VERMELHO_DE_ACEITE = [
	(ts) => evento.mudanca(ts, 'src/a.js', 'principal'),
	(ts) => evento.mudanca(ts, 'features/login.test.js', 'principal'),
	(ts) => evento.teste(ts, um([true, false])),
	(ts) => evento.focado(ts, true, undefined, 'npx vitest run features/login.test.js'),
	(ts) => evento.focado(ts, um([true, false]), undefined, 'npx vitest run src/a.test.js'),
	(ts) => evento.avaliacao(ts, 'aceite', false),
	(ts) => evento.avaliacao(ts, 'propriedade', true),
];

const PROPRIEDADES = {
	'todo git solto atrás de um lançador publica': () => {
		const c = `${um(LANCADORES)} ${um(GITS)} ${um(OPCOES_GIT)}${um(VERBOS)}`;
		return [c, publicou(c)];
	},
	'um verbo na entrada de um git solto publica': () => {
		const v = um(VERBOS);
		const c = `${um(['xargs', 'xargs -n1', 'xargs -r', 'parallel'])} ${um(GITS)} ${um([`<<< "${v}"`, `<<EOF\n${v}\nEOF`])}`;
		return [c, publicou(c)];
	},
	'um git que o shell expande de chaves publica': () => {
		const c = `${um(LANCADORES)} ${um(['{git,}', '{,git}', '{git,x}', '/usr/bin/{git,}', '{git.exe,}'])} ${um(OPCOES_GIT)}${um(VERBOS)}`;
		return [c, publicou(c)];
	},
	'a busca de pr acha o que o regex antigo achava': () => {
		const t = textoDePr();
		return [t, analisa(t).brutos.has('pr') === PR_BRUTO_ANTIGO.test(t)];
	},
	'a lista que o claude lê como prompt fica no texto': () => {
		const c = `claude -p ${um(['--', '--append-system-prompt', '--system-prompt', '--model', '--settings', '{--,}', '$X'])} ${um(['--allowedTools "Bash(git push)"', '"--allowedTools=Bash(git push)"', '--allowedTools "rode git push"'])}`;
		return [c, publicou(c)];
	},
	'palavras soltas sem um git que abre comando não publicam': () => {
		const c = ['claude', ...varios(1 + sorteia(5), () => um(PALAVRAS_SOLTAS))].join(' ');
		return [c, !publicou(c)];
	},
	'todo relatório completo é aceito': () => {
		const texto = relatorio(varios(1 + sorteia(3), cria));
		return [texto, faltasDoRelatorio(leRelatorio(texto)).length === 0];
	},
	'toda correção com citação vai ao sonnet': () => {
		const texto = `Papel: correcao\n${escreve(varios(1 + sorteia(3), cria))}`;
		return [texto, temCorrecaoFechada(texto)];
	},
	'uma correção ou um teste sem valor vai ao opus': () => {
		const texto = escreve(trocaUm(varios(1 + sorteia(3), cria), () => ({ [um(['correcao', 'teste'])]: semValor() })));
		return [texto, !temCorrecaoFechada(texto)];
	},
	'uma correção ou um teste em prosa vai ao opus': () => {
		const texto = escreve(trocaUm(varios(1 + sorteia(3), cria), () => ({ [um(['correcao', 'teste'])]: prosa() })));
		return [texto, !temCorrecaoFechada(texto)];
	},
	'um achado alto sob qualquer título nunca fica leve': () => {
		const leves = varios(1 + sorteia(3), () => ({ ...cria(), gravidade: 'baixa' }));
		const texto = relatorio([...leves, { ...cria(), gravidade: 'alta', titulo: um([undefined, ...TITULOS_ERRADOS]) }], 'baixa');
		return [texto, !ehLeve(texto)];
	},
	'uma gravidade alta ou média fora dos campos nunca fica leve': () => {
		const grave = `${um(['Gravidade:', '**Gravidade:**', 'gravidade :'])} ${um(['alta', '**alta**', '`alta`', 'média', '`média`', 'media'])}`;
		const linha = um([`## ${grave}`, `### Defeito 2, ${grave}`, `O segundo defeito tem ${grave}.`, `| fila | ${grave} |`, `## Resumo\nPerde dados. ${grave}`]);
		const leves = varios(sorteia(3), () => ({ ...cria(), gravidade: 'baixa' }));
		const corpo = escreve(leves);
		const texto = `${um([`${linha}\n\n${corpo}`, `${corpo}\n\n${linha}`])}\n\n## Fim\nGravidade: ${leves.length ? 'baixa' : 'nenhuma'}`;
		return [texto, !ehLeve(texto)];
	},
	'um relatório em NFD é lido como em NFC': () => {
		const texto = relatorio(varios(1 + sorteia(3), cria));
		const le = (forma) => JSON.stringify(leRelatorio(texto.normalize(forma)));
		return [texto, le('NFD') === le('NFC')];
	},
	'uma revisão grave sem revisão leve depois mantém a correção reprovada': () => {
		const eventos = varios(2 + sorteia(5), (i) => {
			const papel = um(['correcao', 'revisao']);
			const inicio = i * 2 + sorteia(2);
			return evento.revisao(T(inicio), { id: `${i}`, agente: 'general-purpose', prompt: `Papel: ${papel}\nx`, model: 'opus', concluido: T(inicio + 1 + sorteia(6)), leve: papel === 'revisao' && sorteia(2) === 1 });
		});
		const correcoes = eventos.filter((e) => e.prompt.startsWith('Papel: correcao'));
		const julgam = eventos.filter((e) => !correcoes.includes(e) && correcoes.some((c) => c.concluido <= e.ts));
		const texto = eventos.map((e) => `${e.prompt.split('\n')[0]} ${(e.ts - T(0)) / 60e3}-${(e.concluido - T(0)) / 60e3} ${e.leve ? 'leve' : 'grave'}`).join(' | ');
		return [texto, !julgam.length || julgam.at(-1).leve || correcaoReprovada(eventos)];
	},
	'uma mudança sem teste verde depois dela nunca publica': () => {
		const nomes = [...passos(8), um(MUDAM), ...passos(6, sem('verde'))];
		return [nomes.join(' '), falta(julga(nomes), 'verde')];
	},
	'um teste verde só em outra worktree nunca publica': () => {
		const nomes = [...passos(8), um(MUDAM), ...passos(6)];
		const eventos = sequencia(nomes).map((e) => (e.tipo === 'teste' ? { ...e, raiz: 'outra' } : e));
		const r = decide(eventos, analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA, raiz: 'aqui' });
		return [nomes.join(' '), falta(r, 'verde')];
	},
	'um teste vermelho por último nunca publica': () => {
		const nomes = [...passos(8), 'vermelho', ...passos(5, sem('verde'))];
		return [nomes.join(' '), falta(julga(nomes, um(['feat: x', 'fix: x'])), 'verde')];
	},
	'um teste verde depois da última mudança publica fora de caminho de risco': () => {
		const nomes = [...passos(8, sem('risco', 'correcaoDelegada')), um(['mudanca', 'commitDeSubagente']), ...passos(4, ['vermelho', 'leitura', 'publicacao']), 'verde', ...passos(4, ['leitura', 'publicacao', 'verde'])];
		return [nomes.join(' '), julga(nomes).libera];
	},
	'uma mudança em caminho de risco sem leitura depois dela nunca publica': () => {
		const nomes = [...passos(8), 'risco', ...passos(6, sem('leitura', 'publicacao')), 'verde'];
		const desde = nomes.lastIndexOf('publicacao') + 1;
		const lida = nomes.indexOf('leitura', nomes.indexOf('risco', desde));
		return [nomes.join(' '), lida >= 0 || falta(julga(nomes), 'leitura')];
	},
	'a janela nunca pede uma segunda leitura': () => {
		const nomes = [...passos(8), 'risco', ...passos(4, sem('publicacao')), 'leitura', ...passos(10, sem('publicacao'))];
		return [nomes.join(' '), !falta(julga(nomes), 'leitura')];
	},
	'uma correção sem teste vermelho antes do verde nunca publica': () => {
		const [delegada, mensagem] = um([[false, 'fix: x'], [false, 'fix(hooks)!: x'], [false, 'fixup! fix: x'], [true, 'feat: x']]);
		const nomes = [...passos(6, sem('vermelho')), 'mudanca', ...(delegada ? ['correcaoDelegada'] : []), ...passos(4, sem('vermelho', 'publicacao')), 'verde', ...passos(3, ['verde', 'leitura'])];
		return [`${mensagem}: ${nomes.join(' ')}`, falta(julga(nomes, mensagem), 'vermelho')];
	},
	'uma correção com vermelho, mudança e verde publica fora de caminho de risco': () => {
		const nomes = [...passos(6, sem('risco')), um(['mudanca', 'publicacao']), 'vermelho', ...passos(4, ['publicacao', 'leitura', 'vermelho']), 'mudanca', ...passos(4, ['mudanca', 'correcaoDelegada', 'vermelho', 'verde']), 'verde'];
		return [nomes.join(' '), julga(nomes, 'fix: x').libera];
	},
	'uma mudança só em caminho sem teste não muda a decisão': () => {
		const prova = { ...PROVA, semTeste: ['docs'] };
		const nomes = [...passos(8), 'mudanca', ...passos(6)];
		const eventos = sequencia(nomes);
		const docs = varios(1 + sorteia(4), () => evento.mudanca(T(sorteia(nomes.length + 2)) + 30e3, 'docs/a.md', 'principal'));
		const mensagem = um(['feat: x', 'fix: x', 'chore: x']);
		const pede = (lista) => JSON.stringify(decide(lista, analisa(`git commit -m "${mensagem}"`), { indice: ['src/a.js'], arvore: [], prova }));
		return [`${mensagem}: ${nomes.join(' ')}`, pede(eventos) === pede([...eventos, ...docs])];
	},
	'um teste focado nunca vale como o teste completo': () => {
		const nomes = [...passos(8), um(MUDAM), ...passos(6, sem('verde'))];
		const focados = varios(1 + sorteia(4), () => evento.focado(T(sorteia(nomes.length + 2)) + 30e3, sorteia(2) === 1, undefined, 'npx x a'));
		const r = decide([...sequencia(nomes), ...focados], analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA });
		return [nomes.join(' '), falta(r, 'verde')];
	},
	'um feat ou fix sem avaliação nunca publica código': () => {
		const tipo = um(['propriedade', 'mutacao']);
		const nomes = [...passos(8), ...(tipo === 'mutacao' ? ['risco'] : []), 'verde'];
		const eventos = sequencia(nomes).filter((e) => e.tipo !== 'avaliacao' || e.avalia !== tipo);
		const r = decide(eventos, analisa(`git commit -m "${um(['feat: x', 'fix(a)!: x', 'fixup! feat: x'])}"`), { indice: ['src/a.js'], arvore: [], prova: PROVA });
		return [`${tipo}: ${nomes.join(' ')}`, falta(r, tipo)];
	},
	'o conteúdo provado dispensa a suíte, e o reprovado a exige, em qualquer ordem de eventos': () => {
		const nomes = [...passos(8), um(MUDAM), ...passos(6)];
		const passou = sorteia(2) === 1;
		const r = decide(sequencia(nomes), analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA, provado: { passou, raiz: 'outra', ts: T(0) } });
		return [`${passou}: ${nomes.join(' ')}`, falta(r, 'verde') === !passou];
	},
	'um conteúdo que mudou desde o último verde nunca publica': () => {
		const nomes = [...passos(8), 'verde', ...passos(4, sem('verde'))];
		const eventos = sequencia(nomes).map((e) => (e.tipo === 'teste' ? { ...e, id: `t${e.ts}` } : e));
		const verdes = eventos.filter((e) => e.tipo === 'teste' && e.passou);
		const r = decide(eventos, analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA, mudou: { [verdes.at(-1).id]: ['src/a.js'] } });
		return [nomes.join(' '), falta(r, 'verde')];
	},
	'o conteúdo provado não dispensa o vermelho de uma correção': () => {
		const nomes = [...passos(6, sem('vermelho')), 'mudanca', ...passos(4, sem('vermelho'))];
		const r = decide(sequencia(nomes), analisa('git commit -m "fix: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA, provado: { passou: true, raiz: undefined, ts: T(0) } });
		return [nomes.join(' '), falta(r, 'vermelho')];
	},
	'um projeto sem comando de teste válido nunca publica código': () => {
		const problema = um(['ausente', 'ilegivel', 'comando', 'lint', 'risco', 'semTeste', 'focado']);
		const nomes = [...passos(8), 'verde'];
		return [`${problema}: ${nomes.join(' ')}`, !julga(nomes, 'feat: x', { problema }).libera];
	},
	'um feat com aceite declarado nunca passa sem o vermelho e o verde do aceite': () => {
		const eventos = varios(1 + sorteia(8), (i) => um(SEM_VERMELHO_DE_ACEITE)(T(i)));
		const r = decide([...eventos, evento.teste(T(20), true), ...AVALIADO], analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA_COM_ACEITE });
		return [eventos.map((e) => `${e.tipo}:${e.arquivo ?? e.comando ?? e.passou ?? ''}`).join(' '), !r.libera && r.falta.includes('testeDeAceite')];
	},
	'mudar o aceite e vê-lo vermelho e depois verde sempre tira a falta de aceite': () => {
		const antes = varios(sorteia(6), (i) => um(SEM_VERMELHO_DE_ACEITE)(T(i)));
		const comando = um(['npx vitest run features/login.test.js', 'npx vitest run ./features', "npx vitest run 'features/a b.test.js'"]);
		const prova = [evento.mudanca(T(10), 'features/login.test.js', 'principal'), evento.focado(T(11), false, undefined, comando), evento.mudanca(T(12), 'src/a.js', 'principal'), evento.focado(T(13), true, undefined, comando), evento.teste(T(14), true)];
		const r = decide([...antes, ...prova, ...AVALIADO], analisa('git commit -m "feat: x"'), { indice: ['src/a.js'], arvore: [], prova: PROVA_COM_ACEITE });
		return [`${comando} depois de ${antes.length} eventos`, r.libera || !r.falta.includes('testeDeAceite')];
	},
	'mover as linhas de um arquivo de teste nunca desliga teste': () => {
		const linhas = varios(1 + sorteia(6), linhaDeTeste);
		const texto = diffDe(um(ARQUIVOS_DE_TESTE), linhas, embaralha(linhas));
		return [texto, desligados(doDiff(texto)).length === 0];
	},
	'um marcador a mais num arquivo de teste dá exatamente um desligado': () => {
		const linhas = varios(sorteia(6), linhaDeTeste);
		const texto = diffDe(um(ARQUIVOS_DE_TESTE), linhas, embaralha([...linhas, um(MARCADORES)]));
		return [texto, desligados(doDiff(texto)).length === 1];
	},
	'marcador fora de arquivo de teste nunca desliga teste': () => {
		const texto = diffDe(um(['src/a.js', 'app/conta.py', 'README.md', 'src/testemunha.go']), [], varios(1 + sorteia(4), () => um(MARCADORES)));
		return [texto, desligados(doDiff(texto)).length === 0];
	},
};

let falhas = 0;
for (const [nome, sonda] of Object.entries(PROPRIEDADES)) {
	let quebras = 0;
	let menor = null;
	for (let i = 0; i < CASOS; i++) {
		const [texto, vale] = sonda();
		if (vale) continue;
		quebras++;
		if (menor === null || texto.length < menor.length) menor = texto;
	}
	if (quebras) falhas++;
	console.log(quebras ? `FALHA propriedade: ${nome}: ${quebras} de ${CASOS}, semente ${SEMENTE}, menor caso ${JSON.stringify(menor)}` : `ok   propriedade: ${nome}: ${CASOS} casos`);
}
console.log(falhas ? `${falhas} FALHA(S)` : 'TODOS OK');
process.exit(falhas ? 1 : 0);
