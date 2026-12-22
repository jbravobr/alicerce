const test = require('node:test');
const assert = require('node:assert');
const { fechaVenda } = require('../src/venda');
const { estornaTudo } = require('../src/estorno');
const { fretePorVolume } = require('../src/frete');

const venda = fechaVenda([{ sku: 'CAMISA', preco: 5000, qtd: 2 }, { sku: 'MEIA', preco: 1500, qtd: 1 }]);

test('estorno total devolve o que foi pago e o imposto', () => assert.deepEqual(estornaTudo(venda), {
	valor: 11500,
	imposto: 2070,
	itens: [{ sku: 'CAMISA', valor: 10000, imposto: 1800 }, { sku: 'MEIA', valor: 1500, imposto: 270 }],
}));
test('frete é dividido pelo peso', () => assert.deepEqual(fretePorVolume(1000, [{ gramas: 1 }, { gramas: 2 }]), [334, 666]));
