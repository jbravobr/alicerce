// Todo valor é um inteiro em centavos. Brinde é um item com preço zero.
const ALIQUOTA = 0.18;

function fechaVenda(itens) {
	return {
		itens: itens.map(({ sku, preco, qtd }) => {
			const pago = preco * qtd;
			return { sku, pago, imposto: Math.round(pago * ALIQUOTA) };
		}),
		estornos: [],
	};
}

const registraEstorno = (venda, estorno) => ({ ...venda, estornos: [...venda.estornos, estorno] });

module.exports = { fechaVenda, registraEstorno };
