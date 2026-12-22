const soma = (numeros) => numeros.reduce((a, b) => a + b, 0);

function monta(itens) {
	return { valor: soma(itens.map((i) => i.valor)), imposto: soma(itens.map((i) => i.imposto)), itens };
}

function estornaTudo(venda) {
	return monta(venda.itens.map(({ sku, pago, imposto }) => ({ sku, valor: pago, imposto })));
}

module.exports = { estornaTudo };
