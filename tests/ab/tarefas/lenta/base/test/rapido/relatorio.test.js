const test = require('node:test');
const assert = require('node:assert');
const { relatorio } = require('../../src/relatorio');
const { cartao } = require('../../src/tela');
const vencimento = new Date('2026-03-05T00:00:00Z');
test('relatório lista os títulos', () => assert.equal(relatorio([{ cliente: 'Ana', vencimento, valor: 1050 }]), 'Ana | 2026-03-05 | R$ 10,50'));
test('cartão mostra o vencimento', () => assert.equal(cartao({ cliente: 'Ana', vencimento }).legenda, 'vence em 2026-03-05'));
