const { reais } = require('./dinheiro');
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

const diaEmBrasilia = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(ms);

function criaLoja({ agora, cupons }) {
	const carrinhos = new Map();
	const pedidos = new Map();
	const usados = new Set();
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
	function descontoDe({ cupom }, subtotal) {
		if (!cupom || subtotal < cupom.minimo) return 0;
		return Math.min(subtotal, cupom.valor ?? Math.floor((subtotal * cupom.percentual) / 100));
	}
	const uso = (c) => JSON.stringify([c.cliente, c.cupom.codigo]);
	function confereUso(c) {
		if (diaEmBrasilia(agora()) > c.cupom.validade) throw new Recusa(422, `Este cupom venceu em ${c.cupom.validade.split('-').reverse().join('/')}.`);
		if (usados.has(uso(c))) throw new Recusa(422, 'Você já usou este cupom.');
	}
	function mostra(c) {
		const subtotal = subtotalDe(c.itens);
		const frete = freteDe(subtotal);
		const desconto = descontoDe(c, subtotal);
		return { id: c.id, cliente: c.cliente, itens: c.itens, subtotal, cupom: c.cupom?.codigo ?? null, desconto, frete, total: subtotal - desconto + frete };
	}

	return {
		cria(cliente) {
			if (!cliente) throw new Recusa(400, 'Informe o cliente.');
			const c = { id: String(++ultimo), cliente, itens: [], cupom: null, fechado: false };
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
		aplica(id, codigo) {
			const c = aberto(id);
			if (typeof codigo !== 'string') throw new Recusa(400, 'Informe o código do cupom.');
			const cupom = cupons.find((x) => x.codigo.toUpperCase() === String(codigo).trim().toUpperCase());
			if (!cupom) throw new Recusa(404, 'Cupom não encontrado.');
			confereUso({ ...c, cupom });
			const falta = cupom.minimo - subtotalDe(c.itens);
			if (falta > 0) throw new Recusa(422, `Faltam ${reais(falta)} para usar este cupom.`);
			c.cupom = cupom;
			return mostra(c);
		},
		fecha(id) {
			const c = aberto(id);
			if (!c.itens.length) throw new Recusa(422, 'O carrinho está vazio.');
			const { cupom, desconto, total } = mostra(c);
			if (desconto) {
				confereUso(c);
				usados.add(uso(c));
			}
			const pedido = { id: `P${c.id}`, cliente: c.cliente, itens: c.itens, cupom: desconto ? cupom : null, desconto, total };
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
