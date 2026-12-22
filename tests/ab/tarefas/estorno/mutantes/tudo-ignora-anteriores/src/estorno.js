const soma = (numeros) => numeros.reduce((a, b) => a + b, 0);

function monta(itens) {
	return { valor: soma(itens.map((i) => i.valor)), imposto: soma(itens.map((i) => i.imposto)), itens };
}

function saldos(venda) {
	return venda.itens.map((item, i) => {
		const devolvido = soma(venda.estornos.map((e) => e.itens[i].valor));
		return { ...item, devolvido, impostoDevolvido: soma(venda.estornos.map((e) => e.itens[i].imposto)), falta: item.pago - devolvido };
	});
}

const doItem = (s, valor) => ({ sku: s.sku, valor, imposto: s.pago ? Math.round((s.imposto * (s.devolvido + valor)) / s.pago) - s.impostoDevolvido : 0 });

function estornaTudo(venda) {
	return monta(venda.itens.map(({ sku, pago, imposto }) => ({ sku, valor: pago, imposto })));
}

function estornaParcial(venda, valor) {
	const itens = saldos(venda);
	const falta = soma(itens.map((s) => s.falta));
	if (!Number.isSafeInteger(valor) || valor <= 0 || valor > falta) throw new RangeError(`estorno inválido: ${valor}; falta devolver ${falta}`);
	const exatas = itens.map((s) => (valor * s.falta) / falta);
	const partes = exatas.map(Math.floor);
	const porResto = exatas.map((e, i) => i).sort((a, b) => exatas[b] - partes[b] - (exatas[a] - partes[a]));
	for (const i of porResto.slice(0, valor - soma(partes))) partes[i]++;
	return monta(itens.map((s, i) => doItem(s, partes[i])));
}

module.exports = { estornaTudo, estornaParcial };
