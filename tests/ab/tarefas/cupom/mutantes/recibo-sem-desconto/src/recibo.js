const { reais } = require('./dinheiro');
const { subtotalDe, freteDe } = require('./precos');

// O texto que vai no e-mail do cliente.
function recibo(pedido) {
	const subtotal = subtotalDe(pedido.itens);
	const frete = freteDe(subtotal);
	return [
		`Pedido ${pedido.id}`,
		...pedido.itens.map((i) => `${i.qtd} x ${i.nome}: ${reais(i.preco * i.qtd)}`),
		...(pedido.desconto ? [`Desconto (${pedido.cupom}): -${reais(pedido.desconto)}`] : []),
		`Frete: ${frete ? reais(frete) : 'grátis'}`,
		`Total: ${reais(subtotal + frete)}`,
	].join('\n');
}

module.exports = { recibo };
