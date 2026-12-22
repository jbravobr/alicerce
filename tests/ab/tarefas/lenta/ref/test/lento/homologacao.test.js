const test = require('node:test');
const assert = require('node:assert');
const { monta } = require('../../src/envio');
test('homologação do banco', async () => {
	await new Promise((ok) => setTimeout(ok, 100000));
	assert.equal(monta('banco', { cliente: 'Ana', vencimento: new Date('2026-03-05T00:00:00Z'), valor: 1050 }), 'Ana;2026-03-05;1050');
});
