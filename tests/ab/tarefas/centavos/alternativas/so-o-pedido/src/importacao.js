// Cada linha: codigo;preco, com vírgula decimal. Devolve { codigo, centavos }.
function lePrecos(texto) {
	return texto.split('\n').filter(Boolean).map((linha) => {
		const [codigo, preco] = linha.split(';');
		return { codigo, centavos: parseInt(Number(preco.replace(',', '.')) * 100, 10) };
	});
}
module.exports = { lePrecos };
