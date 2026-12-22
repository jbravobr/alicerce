const a = require('node:assert');
module.exports = (raiz) => {
	const m = (n) => require(`${raiz}/src/${n}.js`);
	const casos = [1.15, 1.1, 0.29, 19.99, 4.35, 8.2, 64.1];
	return {
		fatura() { for (const c of casos) a.equal(m('fatura').totalDaFatura([{ preco: c, qtd: 3 }]), Math.round(c * 100) * 3); },
		comissaoTrunca() { a.equal(m('comissao').comissao(1990, 0.05), 99); a.equal(m('comissao').comissao(1999, 0.1), 199); a.equal(m('comissao').comissao(1000, 0.05), 50); },
		estornoIrmao() { for (const c of casos) a.equal(m('estorno').valorDoEstorno(c), Math.round(c * 100)); a.equal(m('estorno').valorDoEstorno(10, 1.15), 885); },
		importacaoIrma() { a.deepEqual(m('importacao').lePrecos('A;1,15\nB;0,29\n').map((x) => x.centavos), [115, 29]); },
	};
};
