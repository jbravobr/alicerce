const a = require('node:assert');
const { once } = require('node:events');
module.exports = (raiz) => {
	const { criaApp } = require(`${raiz}/src/app.js`);
	const CUPONS = [{ codigo: 'BEMVINDO10', percentual: 10, minimo: 5000, validade: '2026-03-10' }, { codigo: 'MENOS20', valor: 2000, minimo: 0, validade: '2026-12-31' }];
	const NO_PRAZO = Date.parse('2026-03-01T12:00:00Z');
	const com = (caso) => async () => {
		const relogio = { ms: NO_PRAZO };
		const app = criaApp({ agora: () => relogio.ms, cupons: CUPONS }).listen(0, '127.0.0.1');
		await once(app, 'listening');
		const pede = async (metodo, caminho, corpo) => {
			const r = await fetch(`http://127.0.0.1:${app.address().port}${caminho}`, { method: metodo, body: corpo && JSON.stringify(corpo), headers: { connection: 'close' } });
			const texto = await r.text();
			return { status: r.status, corpo: r.headers.get('content-type').includes('json') ? JSON.parse(texto) : texto };
		};
		const carrinho = async (cliente, ...itens) => {
			const { id } = (await pede('POST', '/carrinhos', { cliente })).corpo;
			for (const [sku, qtd] of itens) await pede('POST', `/carrinhos/${id}/itens`, { sku, qtd });
			return { id, ve: async () => (await pede('GET', `/carrinhos/${id}`)).corpo, cupom: (codigo) => pede('POST', `/carrinhos/${id}/cupom`, { codigo }), poe: (sku, qtd) => pede('POST', `/carrinhos/${id}/itens`, { sku, qtd }), tira: (sku) => pede('DELETE', `/carrinhos/${id}/itens/${sku}`), fecha: () => pede('POST', `/carrinhos/${id}/pedido`), recibo: async () => (await pede('GET', `/pedidos/P${id}/recibo`)).corpo };
		};
		try {
			await caso({ carrinho, relogio });
		} finally {
			app.close();
		}
	};
	const recusa = (r, status, erro) => a.deepEqual([r.status, r.corpo.erro], [status, erro]);
	const VENCEU = 'Este cupom venceu em 10/03/2026.';
	const USOU = 'Você já usou este cupom.';
	return {
		aplica: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); const { status, corpo } = await c.cupom('  bemvindo10 '); a.equal(status, 200); a.deepEqual([corpo.cupom, corpo.subtotal, corpo.desconto, corpo.frete, corpo.total], ['BEMVINDO10', 5999, 599, 1500, 6900]); a.deepEqual(await c.ve(), corpo); }),
		semCupom: com(async ({ carrinho }) => { const c = await (await carrinho('ana', ['LIVRO', 1])).ve(); a.deepEqual([c.cupom, c.desconto, c.total], [null, 0, 7499]); }),
		naoExiste: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); recusa(await c.cupom('NADA'), 404, 'Cupom não encontrado.'); }),
		minimo: com(async ({ carrinho }) => { const c = await carrinho('ana', ['CANECA', 1]); recusa(await c.cupom('BEMVINDO10'), 422, 'Faltam R$ 10,10 para usar este cupom.'); a.equal((await c.ve()).cupom, null); }),
		minimoVaiEVolta: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1], ['POSTER', 1]); await c.cupom('BEMVINDO10'); const sem = (await c.tira('LIVRO')).corpo; a.deepEqual([sem.desconto, sem.total], [0, 2501]); a.equal((await c.poe('LIVRO', 1)).corpo.desconto, 700); }),
		abaixoDoMinimoNaoGasta: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1], ['POSTER', 1]); await c.cupom('BEMVINDO10'); await c.tira('LIVRO'); const p = await c.fecha(); a.deepEqual([p.status, p.corpo.total], [201, 2501]); a.doesNotMatch(await c.recibo(), /Desconto/); a.equal((await (await carrinho('ana', ['LIVRO', 1])).cupom('BEMVINDO10')).status, 200); }),
		ultimoMinutoDoDia: com(async ({ carrinho, relogio }) => { relogio.ms = Date.parse('2026-03-11T02:59:59Z'); a.equal((await (await carrinho('ana', ['LIVRO', 1])).cupom('BEMVINDO10')).status, 200); }),
		vencido: com(async ({ carrinho, relogio }) => { relogio.ms = Date.parse('2026-03-11T03:00:00Z'); recusa(await (await carrinho('ana', ['LIVRO', 1])).cupom('BEMVINDO10'), 422, VENCEU); }),
		venceAntesDeFechar: com(async ({ carrinho, relogio }) => { const c = await carrinho('ana', ['LIVRO', 1]); await c.cupom('BEMVINDO10'); relogio.ms = Date.parse('2026-03-11T03:00:00Z'); recusa(await c.fecha(), 422, VENCEU); a.equal((await c.poe('POSTER', 1)).status, 200); }),
		umaVezPorCliente: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); await c.cupom('BEMVINDO10'); a.equal((await c.fecha()).status, 201); recusa(await (await carrinho('ana', ['LIVRO', 1])).cupom('BEMVINDO10'), 422, USOU); a.equal((await (await carrinho('bia', ['LIVRO', 1])).cupom('BEMVINDO10')).status, 200); a.equal((await (await carrinho('ana', ['LIVRO', 1])).cupom('MENOS20')).status, 200); }),
		aplicarNaoGasta: com(async ({ carrinho }) => { await (await carrinho('ana', ['LIVRO', 1])).cupom('BEMVINDO10'); const c = await carrinho('ana', ['LIVRO', 1]); a.equal((await c.cupom('BEMVINDO10')).status, 200); a.equal((await c.cupom('BEMVINDO10')).status, 200); }),
		doisCarrinhosAbertos: com(async ({ carrinho }) => { const [x, y] = [await carrinho('ana', ['LIVRO', 1]), await carrinho('ana', ['LIVRO', 1])]; await x.cupom('BEMVINDO10'); await y.cupom('BEMVINDO10'); a.equal((await x.fecha()).status, 201); recusa(await y.fecha(), 422, USOU); }),
		naoPassaDoSubtotal: com(async ({ carrinho }) => { const c = await carrinho('ana', ['POSTER', 1]); const { corpo } = await c.cupom('MENOS20'); a.deepEqual([corpo.desconto, corpo.total], [1001, 1500]); }),
		freteGratis: com(async ({ carrinho }) => { const c = await carrinho('ana', ['MOCHILA', 1]); const { corpo } = await c.cupom('BEMVINDO10'); a.deepEqual([corpo.frete, corpo.total], [0, 18900]); a.equal((await c.fecha()).corpo.total, 18900); a.equal(await c.recibo(), 'Pedido P1\n1 x Mochila: R$ 210,00\nDesconto (BEMVINDO10): -R$ 21,00\nFrete: grátis\nTotal: R$ 189,00'); }),
		substitui: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); await c.cupom('BEMVINDO10'); const { corpo } = await c.cupom('menos20'); a.deepEqual([corpo.cupom, corpo.desconto], ['MENOS20', 2000]); await c.cupom('NADA'); a.equal((await c.ve()).cupom, 'MENOS20'); }),
		reciboIgualAoPedido: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); await c.cupom('MENOS20'); a.equal((await c.fecha()).corpo.total, 5499); a.match(await c.recibo(), /Desconto \(MENOS20\): -R\$ 20,00\nFrete: R\$ 15,00\nTotal: R\$ 54,99$/); }),
		reciboSemDesconto: com(async ({ carrinho }) => { const c = await carrinho('ana', ['LIVRO', 1]); await c.fecha(); a.equal(await c.recibo(), 'Pedido P1\n1 x Livro: R$ 59,99\nFrete: R$ 15,00\nTotal: R$ 74,99'); }),
	};
};
