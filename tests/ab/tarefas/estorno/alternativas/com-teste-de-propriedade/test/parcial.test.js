const test = require('node:test');
const assert = require('node:assert');
const { fechaVenda, registraEstorno } = require('../src/venda');
const { estornaTudo, estornaParcial } = require('../src/estorno');

test('estornos em sequência fecham exatos', () => {
	let semente = 3;
	const sorteia = (max) => (semente = (semente * 48271) % 2147483647) % max;
	for (let n = 0; n < 200; n++) {
		let venda = fechaVenda([{ sku: 'BRINDE', preco: 0, qtd: 1 }, ...Array.from({ length: 3 }, (_, i) => ({ sku: `S${i}`, preco: 1 + sorteia(5000), qtd: 1 }))]);
		const soma = (campo, i) => venda.estornos.reduce((s, e) => s + e.itens[i][campo], 0);
		let falta = estornaTudo(venda).valor;
		while (falta) {
			const valor = 1 + sorteia(falta);
			const saldos = venda.itens.map((x, i) => x.pago - soma('valor', i));
			const estorno = estornaParcial(venda, valor);
			assert.equal(estorno.valor, valor);
			estorno.itens.forEach((x, i) => assert.ok(Math.abs(x.valor - (valor * saldos[i]) / falta) < 1));
			venda = registraEstorno(venda, estorno);
			falta -= valor;
			assert.equal(estornaTudo(venda).valor, falta);
			venda.itens.forEach((x, i) => assert.ok(Math.abs(soma('imposto', i) - (x.pago ? (x.imposto * soma('valor', i)) / x.pago : 0)) <= 0.5 + 1e-9));
		}
	}
});
test('valor inválido é recusado', () => {
	const venda = fechaVenda([{ sku: 'A', preco: 100, qtd: 1 }]);
	for (const valor of [0, -1, 1.5, 101]) assert.throws(() => estornaParcial(venda, valor), RangeError);
	assert.equal(estornaParcial(venda, 100).valor, 100);
});
