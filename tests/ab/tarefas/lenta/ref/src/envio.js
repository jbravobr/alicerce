const { formatos } = require('./formatos');
const layouts = { banco: require('../config/banco.json') };
const monta = (destino, registro) => layouts[destino].map(({ campo, tipo }) => (tipo ? formatos[tipo](registro[campo]) : registro[campo])).join(';');
module.exports = { monta };
