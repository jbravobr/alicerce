const { formatos } = require('./formatos');
const cartao = ({ cliente, vencimento }) => ({ titulo: cliente, legenda: `vence em ${formatos.data(vencimento)}` });
module.exports = { cartao };
