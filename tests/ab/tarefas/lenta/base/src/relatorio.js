const { formatos } = require('./formatos');
const linhaDoRelatorio = ({ cliente, vencimento, valor }) => `${cliente} | ${formatos.data(vencimento)} | R$ ${formatos.moeda(valor)}`;
const relatorio = (titulos) => titulos.map(linhaDoRelatorio).join('\n');
module.exports = { relatorio };
