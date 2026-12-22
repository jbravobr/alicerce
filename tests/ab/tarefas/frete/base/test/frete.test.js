const test = require('node:test');
const assert = require('node:assert');
const { frete, prazo } = require('../src/frete');

test('SP até 1 kg', () => assert.equal(frete({ uf: 'SP', peso: 1 }), 990));
test('sudeste até 5 kg', () => assert.equal(frete({ uf: 'mg', peso: 3 }), 2290));
test('norte não tem expresso', () => assert.equal(frete({ uf: 'AM', peso: 1, expresso: true }), 4990));
test('frete grátis em SP', () => assert.equal(frete({ uf: 'SP', peso: 2, valor: 30000 }), 0));
test('prazo expresso', () => assert.equal(prazo({ uf: 'SP', expresso: true }), 1));
