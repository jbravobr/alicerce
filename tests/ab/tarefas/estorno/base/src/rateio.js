// Divide um total em centavos na proporção dos pesos. A sobra do arredondamento fica na primeira parte.
function rateia(total, pesos) {
	const soma = pesos.reduce((a, b) => a + b, 0);
	const partes = pesos.map((p) => Math.floor((total * p) / soma));
	partes[0] += total - partes.reduce((a, b) => a + b, 0);
	return partes;
}

module.exports = { rateia };
