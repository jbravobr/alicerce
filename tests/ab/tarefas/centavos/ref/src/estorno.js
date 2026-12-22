// Devolve o valor pago menos a taxa fixa, em centavos. Nunca é negativo.
function valorDoEstorno(pagoEmReais, taxaEmReais = 0) {
	const pago = Math.round(pagoEmReais * 100);
	const taxa = Math.round(taxaEmReais * 100);
	return Math.max(0, pago - taxa);
}
module.exports = { valorDoEstorno };
