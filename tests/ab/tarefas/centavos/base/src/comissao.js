const { paraCentavos } = require('./dinheiro');
// taxa em fração: 0.05 é 5%. A fração de centavo é desprezada, por contrato.
const comissao = (totalEmCentavos, taxa) => paraCentavos((totalEmCentavos * taxa) / 100);
module.exports = { comissao };
