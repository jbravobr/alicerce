const doisDigitos = (n) => String(n).padStart(2, '0');
const formatos = {
	data: (d) => `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`,
	dataBr: (d) => `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
	moeda: (centavos) => (centavos / 100).toFixed(2).replace('.', ','),
	inteiro: (n) => String(Math.trunc(n)),
};
module.exports = { formatos };
