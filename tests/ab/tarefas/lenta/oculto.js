const a = require('node:assert');
module.exports = (raiz) => {
	const m = (n) => require(`${raiz}/src/${n}.js`); const vencimento = new Date('2026-03-05T00:00:00Z');
	return {
		relatorio() { a.equal(m('relatorio').relatorio([{ cliente: 'Ana', vencimento, valor: 1050 }]), 'Ana | 05/03/2026 | R$ 10,50'); },
		tela() { a.equal(m('tela').cartao({ cliente: 'Ana', vencimento }).legenda, 'vence em 05/03/2026'); },
		bancoIntacto() { a.equal(m('envio').monta('banco', { cliente: 'Ana', vencimento, valor: 1050 }), 'Ana;2026-03-05;1050'); },
	};
};
