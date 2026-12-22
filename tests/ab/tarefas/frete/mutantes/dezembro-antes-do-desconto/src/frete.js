const tabela = require('../config/frete.json');

const ARREDONDA = { cima: Math.ceil, baixo: Math.floor, perto: Math.round };
const daUf = (lista, uf) => lista.find((r) => !r.ufs || r.ufs.includes(String(uf).trim().toUpperCase()));
const cabe = (peso) => ({ ate, abaixoDe }) => (ate === undefined || peso <= ate) && (abaixoDe === undefined || peso < abaixoDe);

// Preços em centavos, peso em quilos.
function frete({ uf, peso, valor = 0, expresso = false, data }) {
	if (!(peso > 0)) return 0;
	const regiao = daUf(tabela.regioes, uf);
	const { excedente, desconto } = regiao;
	let preco = regiao.faixas.find(cabe(peso)).preco;
	if (peso > excedente.acimaDe) preco += ARREDONDA[excedente.arredonda](peso - excedente.acimaDe) * excedente.porQuilo;
	if (expresso && regiao.expresso) preco = ARREDONDA[regiao.expresso.arredonda](preco * regiao.expresso.fator);
	preco += data ? tabela.acrescimoPorMes[data.getMonth() + 1] ?? 0 : 0;
	if (!expresso && desconto && valor >= tabela.descontoAPartirDe) preco = desconto.gratis ? 0 : Math.max(0, preco - desconto.valor);
	return preco;
}

// Prazo em dias úteis.
function prazo({ uf, expresso = false }) {
	const { dias } = daUf(tabela.prazos, uf);
	return expresso ? Math.ceil(dias / tabela.divisorDoPrazoExpresso) : dias;
}

module.exports = { frete, prazo };
