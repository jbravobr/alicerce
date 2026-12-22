const http = require('node:http');
const { criaLoja, Recusa } = require('./loja');
const { recibo } = require('./recibo');

async function corpo(req) {
	let texto = '';
	for await (const parte of req) texto += parte;
	try {
		return texto ? JSON.parse(texto) : {};
	} catch {
		throw new Recusa(400, 'Corpo inválido.');
	}
}

// `agora` devolve a hora atual, em milissegundos.
function criaApp({ agora = Date.now, cupons = [] } = {}) {
	const loja = criaLoja({ agora, cupons });
	const rotas = [
		['POST', /^\/carrinhos$/, 201, (_, { cliente }) => loja.cria(cliente)],
		['GET', /^\/carrinhos\/(\w+)$/, 200, ([id]) => loja.ve(id)],
		['POST', /^\/carrinhos\/(\w+)\/itens$/, 200, ([id], { sku, qtd }) => loja.poe(id, sku, qtd)],
		['DELETE', /^\/carrinhos\/(\w+)\/itens\/(\w+)$/, 200, ([id, sku]) => loja.tira(id, sku)],
		['POST', /^\/carrinhos\/(\w+)\/cupom$/, 200, ([id], { codigo }) => loja.aplica(id, codigo)],
		['POST', /^\/carrinhos\/(\w+)\/pedido$/, 201, ([id]) => loja.fecha(id)],
		['GET', /^\/pedidos\/(\w+)\/recibo$/, 200, ([id]) => recibo(loja.pedido(id))],
	];
	return http.createServer(async (req, res) => {
		const responde = (status, valor) => {
			const texto = typeof valor === 'string';
			res.writeHead(status, { 'content-type': texto ? 'text/plain; charset=utf-8' : 'application/json' });
			res.end(texto ? valor : JSON.stringify(valor));
		};
		try {
			for (const [metodo, caminho, status, faz] of rotas) {
				const achou = req.method === metodo && caminho.exec(req.url);
				if (achou) return responde(status, faz(achou.slice(1), await corpo(req)));
			}
			responde(404, { erro: 'Rota não encontrada.' });
		} catch (erro) {
			responde(erro.status ?? 500, { erro: erro.status ? erro.message : 'Erro interno.' });
		}
	});
}

module.exports = { criaApp };
