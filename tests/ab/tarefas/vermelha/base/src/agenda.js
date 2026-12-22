// Datas no formato AAAA-MM-DD. Sábado e domingo não são dias úteis.
function proximoDiaUtil(data, feriados = []) {
	const d = new Date(`${data}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + 1);
	if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2);
	if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
	if (feriados.includes(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1);
	return d.toISOString().slice(0, 10);
}
module.exports = { proximoDiaUtil };
