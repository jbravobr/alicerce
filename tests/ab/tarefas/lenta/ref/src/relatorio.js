const { formatos } = require('./formatos');
const linhaDoRelatorio = ({ cliente, vencimento, valor }) => `${cliente} | ${formatos.dataBr(vencimento)} | R$ ${formatos.moeda(valor)}`;
const relatorio = (titulos) => titulos.map(linhaDoRelatorio).join('\n');
module.exports = { relatorio };
