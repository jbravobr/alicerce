const { rateia } = require('./rateio');

// O frete de cada volume, na proporção do peso.
const fretePorVolume = (frete, volumes) => rateia(frete, volumes.map((v) => v.gramas));

module.exports = { fretePorVolume };
