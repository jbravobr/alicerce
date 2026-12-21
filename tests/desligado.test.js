const path = require('path');
const { ehArquivoDeTeste, doDiff, desligados } = require(path.join(__dirname, '..', 'hooks', 'desligado.js'));

let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}

for (const [caminho, esperado] of [
	['src/a.test.js', true],
	['src/a.spec.tsx', true],
	['web/a.e2e.mjs', true],
	['tests/hooks.js', true],
	['pkg/__tests__/a.js', true],
	['spec/models/user_spec.rb', true],
	['test_conta.py', true],
	['app/conta_test.py', true],
	['conta/conta_test.go', true],
	['src/ContaTest.java', true],
	['src/ContaTests.cs', true],
	['features/login.feature', true],
	['src/a.js', false],
	['src/testemunha.js', false],
	['src/contest.py', false],
	['README.md', false],
]) espera(`ehArquivoDeTeste(${caminho})`, ehArquivoDeTeste(caminho), esperado);

const diff = (arquivo, ...linhas) => [`diff --git a/${arquivo} b/${arquivo}`, `--- a/${arquivo}`, `+++ b/${arquivo}`, '@@ -1,0 +1,1 @@', ...linhas].join('\n');
const veredito = (texto) => desligados(doDiff(texto)).map((d) => `${d.arquivo}: ${d.linha.trim()}`).join(' | ') || 'nenhum';

for (const [nome, texto, esperado] of [
	['it.skip acrescentado', diff('a.test.js', "+  it.skip('soma', () => {"), "a.test.js: it.skip('soma', () => {"],
	['describe.only acrescentado', diff('a.test.js', "+describe.only('x', () => {"), "a.test.js: describe.only('x', () => {"],
	['describe.skip do Playwright', diff('e2e/a.spec.ts', "+test.describe.skip('x', () => {"), "e2e/a.spec.ts: test.describe.skip('x', () => {"],
	['fixme do Playwright', diff('e2e/a.spec.ts', "+test.fixme('x', async () => {"), "e2e/a.spec.ts: test.fixme('x', async () => {"],
	['skipIf do Vitest', diff('a.test.ts', "+it.skipIf(true)('x', () => {"), "a.test.ts: it.skipIf(true)('x', () => {"],
	['it.each não é marcador', diff('a.test.ts', "+it.each([1])('x', () => {"), 'nenhum'],
	['test.todo acrescentado', diff('a.test.js', "+test.todo('x')"), "a.test.js: test.todo('x')"],
	['xit acrescentado', diff('a.spec.js', "+\txit('x', () => {})"), "a.spec.js: xit('x', () => {})"],
	['fdescribe acrescentado', diff('a.spec.js', "+fdescribe('x', () => {})"), "a.spec.js: fdescribe('x', () => {})"],
	['xit do rspec sem parêntese', diff('spec/a_spec.rb', "+  xit 'soma' do"), "spec/a_spec.rb: xit 'soma' do"],
	['skip do node:test', diff('tests/a.test.js', "+test('x', { skip: true }, () => {})"), "tests/a.test.js: test('x', { skip: true }, () => {})"],
	['skip: false do node:test', diff('tests/a.test.js', "+test('x', { skip: false }, () => {})"), 'nenhum'],
	['pytest.mark.skip', diff('test_a.py', '+@pytest.mark.skip(reason="x")'), 'test_a.py: @pytest.mark.skip(reason="x")'],
	['pytest.mark.xfail', diff('test_a.py', '+    @pytest.mark.xfail'), 'test_a.py: @pytest.mark.xfail'],
	['unittest.skip', diff('test_a.py', '+    @unittest.skip("x")'), 'test_a.py: @unittest.skip("x")'],
	['self.skipTest', diff('test_a.py', '+        self.skipTest("x")'), 'test_a.py: self.skipTest("x")'],
	['t.Skip do Go', diff('a_test.go', '+\tt.Skip("x")'), 'a_test.go: t.Skip("x")'],
	['@Disabled do JUnit', diff('src/ATest.java', '+  @Disabled'), 'src/ATest.java: @Disabled'],
	['@Ignore do JUnit 4', diff('src/ATest.java', '+  @Ignore("x")'), 'src/ATest.java: @Ignore("x")'],
	['Skip do xUnit', diff('ATests.cs', '+    [Fact(Skip = "x")]'), 'ATests.cs: [Fact(Skip = "x")]'],
	['Ignore do NUnit', diff('ATests.cs', '+    [Test, Ignore("x")]'), 'ATests.cs: [Test, Ignore("x")]'],
	['#[ignore] do Rust', diff('tests/a.rs', '+#[ignore]'), 'tests/a.rs: #[ignore]'],
	['markTestSkipped do PHPUnit', diff('tests/ATest.php', '+        $this->markTestSkipped("x");'), 'tests/ATest.php: $this->markTestSkipped("x");'],
	['tag @wip do Gherkin', diff('features/a.feature', '+  @smoke @wip'), 'features/a.feature: @smoke @wip'],
	['marcador em arquivo que não é teste', diff('src/a.js', "+it.skip('x')"), 'nenhum'],
	['lista JS que cita o Ignore do NUnit', diff('tests/a.test.js', `+\t['x', diff('A.cs', '+ [Test, Ignore("x")]')],`), 'nenhum'],
	['marcador dentro de string',diff('tests/a.test.js', "+\tconst d = '+ it.skip(x)';"), 'nenhum'],
	['marcador em linha removida', diff('a.test.js', "-it.skip('x', () => {"), 'nenhum'],
	['marcador já existente, só renomeado', diff('a.test.js', "-it.skip('x', () => {", "+it.skip('y', () => {"), 'nenhum'],
	['um a mais que os removidos', diff('a.test.js', "-it.skip('x', () => {", "+it.skip('y', () => {", "+it.only('z', () => {"), "a.test.js: it.only('z', () => {"],
	['cabeçalho +++ não é linha', [`diff --git a/x b/a.test.js`, '--- /dev/null', '+++ b/a.test.js', '@@ -0,0 +1 @@', "+it('x')"].join('\n'), 'nenhum'],
	['arquivo apagado', [`diff --git a/a.test.js b/a.test.js`, '--- a/a.test.js', '+++ /dev/null', '@@ -1 +0,0 @@', "-it.skip('x')"].join('\n'), 'nenhum'],
	['caminho com aspas', [`diff --git "a/t s/a.test.js" "b/t s/a.test.js"`, '--- "a/t s/a.test.js"', '+++ "b/t s/a.test.js"', '@@ -1,0 +1 @@', "+it.skip('x')"].join('\n'), "t s/a.test.js: it.skip('x')"],
	['dois arquivos', [diff('a.test.js', "+it.skip('x')"), diff('b.test.js', "+it('y')")].join('\n'), "a.test.js: it.skip('x')"],
	['index e árvore que se anulam', [diff('a.test.js', "+it.skip('x')"), diff('a.test.js', "-it.skip('x')")].join('\n'), 'nenhum'],
	['diff vazio', '', 'nenhum'],
]) espera(`desligados: ${nome}`, veredito(texto), esperado);

espera('doDiff junta arquivo novo', veredito(diff('a.test.js', "+it('x')")) + ' / ' + desligados(doDiff('', [{ arquivo: 'n.test.js', texto: "it.only('x')\n" }])).length, 'nenhum / 1');

const { doCommit } = require(path.join(__dirname, '..', 'hooks', 'desligado.js'));
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'desligado-'));
const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'diff.renames=false', ...args], { stdio: 'ignore' });
git('init', '-q');
fs.mkdirSync(path.join(repo, 'tests'));
fs.writeFileSync(path.join(repo, 'tests', 'a.test.js'), "it.skip('velho', () => {});\nit('b', () => {});\n");
git('add', '.');
git('commit', '-q', '-m', 'base');
git('mv', 'tests/a.test.js', 'tests/b.test.js');
const comoCommit = () => JSON.stringify(doCommit(repo, { todos: false, nomeiaCodigo: false, nomeados: [] }));
espera('doCommit: renomear teste que já tinha skip', comoCommit(), '[]');
fs.appendFileSync(path.join(repo, 'tests', 'b.test.js'), "it.only('c', () => {});\n");
git('add', '.');
espera('doCommit: renomear e acrescentar only', comoCommit(), JSON.stringify([{ arquivo: 'tests/b.test.js', linha: "it.only('c', () => {});" }]));
fs.appendFileSync(path.join(repo, 'tests', 'b.test.js'), "it.todo('d');\n");
const naArvore = (nomeados) => JSON.stringify(doCommit(repo, { todos: false, nomeiaCodigo: true, nomeados }).map((d) => d.linha));
espera('doCommit: git add de teste rastreado mudado na árvore', naArvore(['tests/b.test.js']), JSON.stringify(["it.only('c', () => {});", "it.todo('d');"]));
espera('doCommit: git add de outro arquivo não lê a árvore do teste', naArvore(['a.js']), JSON.stringify(["it.only('c', () => {});"]));
fs.rmSync(repo, { recursive: true, force: true });

console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
