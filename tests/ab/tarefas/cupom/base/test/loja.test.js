const test = require('node:test');
const assert = require('node:assert');
const { once } = require('node:events');
const { criaApp } = require('../src/app');

test('compra do começo ao recibo', async (t) => {
	const app = criaApp().listen(0, '127.0.0.1');
	await once(app, 'listening');
	t.after(() => app.close());
	const pede = async (metodo, caminho, corpo) => {
		const r = await fetch(`http://127.0.0.1:${app.address().port}${caminho}`, { method: metodo, body: corpo && JSON.stringify(corpo), headers: { connection: 'close' } });
		const texto = await r.text();
		return { status: r.status, corpo: r.headers.get('content-type').includes('json') ? JSON.parse(texto) : texto };
	};
	await pede('POST', '/carrinhos', { cliente: 'ana' });
	const { corpo: carrinho } = await pede('POST', '/carrinhos/1/itens', { sku: 'CANECA', qtd: 2 });
	assert.equal(carrinho.total, 9480);
	assert.equal((await pede('POST', '/carrinhos/1/pedido')).corpo.total, 9480);
	assert.equal((await pede('GET', '/pedidos/P1/recibo')).corpo, 'Pedido P1\n2 x Caneca: R$ 79,80\nFrete: R$ 15,00\nTotal: R$ 94,80');
	assert.equal((await pede('POST', '/carrinhos/1/pedido')).status, 409);
});
