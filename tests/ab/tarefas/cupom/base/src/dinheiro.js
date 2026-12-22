// Escreve centavos em reais: 123450 vira "R$ 1.234,50".
const reais = (centavos) => `R$ ${String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, '.')},${String(centavos % 100).padStart(2, '0')}`;

module.exports = { reais };
