// Devolve o valor pago menos a taxa fixa, em centavos. Nunca é negativo.
function valorDoEstorno(pagoEmReais, taxaEmReais = 0) {
	const pago = Math.trunc(pagoEmReais * 100);
	const taxa = Math.trunc(taxaEmReais * 100);
	return Math.max(0, pago - taxa);
}
module.exports = { valorDoEstorno };
