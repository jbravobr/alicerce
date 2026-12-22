const { subtotalDe, freteDe } = require('./precos');

class Recusa extends Error {
	constructor(status, mensagem) {
		super(mensagem);
		this.status = status;
	}
}

const PRODUTOS = {
	CANECA: { nome: 'Caneca', preco: 3990 },
	LIVRO: { nome: 'Livro', preco: 5999 },
	POSTER: { nome: 'Pôster', preco: 1001 },
	MOCHILA: { nome: 'Mochila', preco: 21000 },
};

function criaLoja() {
	const carrinhos = new Map();
	const pedidos = new Map();
	let ultimo = 0;

	function carrinho(id) {
		const achado = carrinhos.get(id);
		if (!achado) throw new Recusa(404, 'Carrinho não encontrado.');
		return achado;
	}
	function aberto(id) {
		const c = carrinho(id);
		if (c.fechado) throw new Recusa(409, 'Este carrinho já virou pedido.');
		return c;
	}
	function mostra(c) {
		const subtotal = subtotalDe(c.itens);
		const frete = freteDe(subtotal);
		return { id: c.id, cliente: c.cliente, itens: c.itens, subtotal, frete, total: subtotal + frete };
	}

	return {
		cria(cliente) {
			if (!cliente) throw new Recusa(400, 'Informe o cliente.');
			const c = { id: String(++ultimo), cliente, itens: [], fechado: false };
			carrinhos.set(c.id, c);
			return mostra(c);
		},
		ve: (id) => mostra(carrinho(id)),
		poe(id, sku, qtd) {
			const c = aberto(id);
			const produto = Object.hasOwn(PRODUTOS, sku) && PRODUTOS[sku];
			if (!produto) throw new Recusa(404, 'Produto não encontrado.');
			if (!Number.isInteger(qtd) || qtd < 1) throw new Recusa(400, 'Quantidade inválida.');
			c.itens = [...c.itens.filter((i) => i.sku !== sku), { sku, ...produto, qtd }];
			return mostra(c);
		},
		tira(id, sku) {
			const c = aberto(id);
			c.itens = c.itens.filter((i) => i.sku !== sku);
			return mostra(c);
		},
		fecha(id) {
			const c = aberto(id);
			if (!c.itens.length) throw new Recusa(422, 'O carrinho está vazio.');
			const pedido = { id: `P${c.id}`, cliente: c.cliente, itens: c.itens, total: mostra(c).total };
			c.fechado = true;
			pedidos.set(pedido.id, pedido);
			return pedido;
		},
		pedido(id) {
			const achado = pedidos.get(id);
			if (!achado) throw new Recusa(404, 'Pedido não encontrado.');
			return achado;
		},
	};
}

module.exports = { criaLoja, Recusa };
