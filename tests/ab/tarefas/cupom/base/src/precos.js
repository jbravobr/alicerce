const FRETE = 1500;
const FRETE_GRATIS_A_PARTIR_DE = 20000;

const subtotalDe = (itens) => itens.reduce((soma, i) => soma + i.preco * i.qtd, 0);
const freteDe = (subtotal) => (subtotal === 0 || subtotal >= FRETE_GRATIS_A_PARTIR_DE ? 0 : FRETE);

module.exports = { subtotalDe, freteDe };
