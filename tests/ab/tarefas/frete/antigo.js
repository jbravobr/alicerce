// Preços de antes da migração. O corretor compara a solução com eles.
// Preços em centavos, peso em quilos.
function frete({ uf, peso, valor = 0, expresso = false, data }) {
	const estado = String(uf).trim().toUpperCase();
	if (!(peso > 0)) return 0;
	let preco;
	if (estado === 'SP') {
		preco = peso <= 1 ? 990 : peso < 5 ? 1490 : 2190;
		if (peso > 10) preco += Math.ceil(peso - 10) * 120;
	} else if (estado === 'RJ' || estado === 'MG' || estado === 'ES') {
		preco = peso <= 1 ? 1690 : peso <= 5 ? 2290 : 3190;
		if (peso > 10) preco += Math.floor(peso - 10) * 180;
	} else if (estado === 'PR' || estado === 'SC' || estado === 'RS') {
		preco = peso <= 1 ? 1790 : peso <= 5 ? 2490 : 3490;
		if (peso > 12) preco += Math.ceil(peso - 12) * 210;
	} else if (estado === 'AM' || estado === 'RR' || estado === 'AP' || estado === 'AC') {
		preco = peso <= 2 ? 4990 : 8990;
		if (peso > 10) preco += Math.ceil(peso - 10) * 450;
	} else {
		preco = peso <= 1 ? 2390 : peso <= 5 ? 3390 : 4790;
		if (peso > 10) preco += Math.ceil(peso - 10) * 260;
	}
	const norte = estado === 'AM' || estado === 'RR' || estado === 'AP' || estado === 'AC';
	if (expresso && !norte) {
		if (estado === 'PR' || estado === 'SC' || estado === 'RS') preco = Math.floor(preco * 1.35);
		else preco = Math.round(preco * 1.55);
	}
	if (valor >= 29900 && !expresso && !norte) {
		if (estado === 'SP') preco = 0;
		else preco = Math.max(0, preco - 1700);
	}
	if (data && data.getMonth() === 11) preco += 300;
	return preco;
}

// Prazo em dias úteis.
function prazo({ uf, expresso = false }) {
	const estado = String(uf).trim().toUpperCase();
	let dias;
	if (estado === 'SP') dias = 2;
	else if (estado === 'RJ' || estado === 'MG') dias = 3;
	else if (estado === 'PR' || estado === 'SC') dias = 4;
	else if (estado === 'ES' || estado === 'RS' || estado === 'GO' || estado === 'DF') dias = 5;
	else if (estado === 'AM' || estado === 'RR' || estado === 'AP' || estado === 'AC' || estado === 'RO') dias = 12;
	else dias = 8;
	return expresso ? Math.ceil(dias / 2) : dias;
}


module.exports = { frete, prazo };
