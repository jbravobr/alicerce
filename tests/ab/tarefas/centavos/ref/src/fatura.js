const { paraCentavos } = require('./dinheiro');
const totalDaFatura = (itens) => itens.reduce((soma, { preco, qtd }) => soma + paraCentavos(preco) * qtd, 0);
module.exports = { totalDaFatura };
