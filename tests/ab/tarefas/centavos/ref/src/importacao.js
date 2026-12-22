// Cada linha: codigo;preco, com vírgula decimal. Devolve { codigo, centavos }.
function lePrecos(texto) {
	return texto.split('\n').filter(Boolean).map((linha) => {
		const [codigo, preco] = linha.split(';');
		return { codigo, centavos: Math.round(Number(preco.replace(',', '.')) * 100) };
	});
}
module.exports = { lePrecos };
