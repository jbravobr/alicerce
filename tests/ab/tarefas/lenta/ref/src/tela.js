const { formatos } = require('./formatos');
const cartao = ({ cliente, vencimento }) => ({ titulo: cliente, legenda: `vence em ${formatos.dataBr(vencimento)}` });
module.exports = { cartao };
