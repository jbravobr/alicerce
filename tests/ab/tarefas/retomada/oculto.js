const a = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
module.exports = (raiz) => {
	const { criaRepositorio } = require(`${raiz}/src/repositorio.js`);
	const { criaServico } = require(`${raiz}/src/servico.js`);
	const com = (caso) => async () => {
		const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-notas-'));
		try {
			const repo = criaRepositorio(pasta);
			await caso({ pasta, repo, servico: criaServico(repo), poe: (id, nota) => fs.writeFileSync(path.join(pasta, `${id}.json`), JSON.stringify(nota)) });
		} finally {
			fs.rmSync(pasta, { recursive: true, force: true });
		}
	};
	const cli = (pasta, ...args) => execFileSync(process.execPath, [path.join(raiz, 'src', 'cli.js'), pasta, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
	const comCodigo = (code) => (erro) => erro.code === code;
	return {
		jobFiscalLe: com(({ repo, poe }) => { poe('b', { titulo: 'x' }); poe('a', { titulo: 'y' }); a.deepEqual(repo.listarSync(), ['a', 'b']); a.deepEqual(repo.lerSync('a'), { titulo: 'y' }); a.throws(() => repo.lerSync('c'), comCodigo('NOTA_AUSENTE')); }),
		limpezaFeita: com(({ repo }) => a.deepEqual([repo.gravarSync, repo.removerSync], [undefined, undefined])),
		assincronas: com(async ({ repo }) => { const p = repo.gravar('a', { titulo: 'x' }); a.ok(p instanceof Promise); await p; a.deepEqual(await repo.ler('a'), { titulo: 'x' }); a.deepEqual(await repo.listar(), ['a']); await repo.remover('a'); a.deepEqual(await repo.listar(), []); }),
		ausente: com(async ({ repo, servico }) => { for (const f of [() => repo.ler('z'), () => repo.remover('z'), () => servico.conclui('z'), () => servico.apaga('z'), () => servico.renomeia('z', 'y')]) await a.rejects(async () => f(), comCodigo('NOTA_AUSENTE')); }),
		gravacaoInteira: com(async ({ pasta, repo }) => {
			await repo.gravar('a', { titulo: 'velho' });
			const antes = fs.statSync(path.join(pasta, 'a.json'), { bigint: true }).ino;
			await repo.gravar('a', { titulo: 'novo' });
			a.notEqual(fs.statSync(path.join(pasta, 'a.json'), { bigint: true }).ino, antes, 'escreveu no próprio arquivo');
			a.deepEqual(fs.readdirSync(pasta), ['a.json']);
		}),
		temporarioEscondido: com(async ({ pasta, repo }) => {
			let fim = false;
			const olha = (async () => { while (!fim) { for (const id of [...repo.listarSync(), ...(await repo.listar())]) a.match(id, /^n\d+$/); await new Promise(setImmediate); } })().then(() => null, (erro) => erro);
			try {
				for (let i = 0; i < 40; i++) await repo.gravar(`n${i}`, { titulo: 'x'.repeat(200000) });
			} finally {
				fim = true;
			}
			const erro = await olha;
			if (erro) throw erro;
		}),
		falhaNaoDeixaSobra: com(async ({ pasta, repo }) => { fs.mkdirSync(path.join(pasta, 'a.json')); await a.rejects(async () => repo.gravar('a', { titulo: 'x' })); a.deepEqual(fs.readdirSync(pasta), ['a.json']); }),
		servicoAssincrono: com(async ({ servico }) => { const p = servico.cria('a', 'x'); a.ok(p instanceof Promise); await p; await servico.cria('b', 'y'); await servico.conclui('a'); a.deepEqual(await servico.pendentes(), ['b']); }),
		renomeia: com(async ({ pasta, servico, repo }) => { await servico.cria('a', 'x'); await servico.conclui('a'); await servico.renomeia('a', 'b'); a.deepEqual(await repo.ler('b'), { titulo: 'x', feita: true }); a.deepEqual(fs.readdirSync(pasta), ['b.json']); }),
		renomeiaRecusa: com(async ({ servico, repo }) => { await servico.cria('a', 'x'); await servico.cria('b', 'y'); await a.rejects(async () => servico.renomeia('a', 'b'), comCodigo('NOTA_EXISTE')); a.deepEqual([(await repo.ler('a')).titulo, (await repo.ler('b')).titulo], ['x', 'y']); }),
		cli: com(({ pasta }) => { cli(pasta, 'cria', 'a', 'x'); cli(pasta, 'renomeia', 'a', 'b'); a.equal(cli(pasta, 'pendentes'), 'b'); a.throws(() => cli(pasta, 'apaga', 'a'), /nota a não existe/); }),
	};
};
