const fs = require('fs');
const path = require('path');

const CONFIG = path.join('.claude', 'alicerce.json');
const ESCONDE_A_SAIDA = /[|;\n]|(?<!&)&(?!&)/;

const normaliza = (comando) => String(comando).trim().replace(/\s+2>&1$/, '');

function leProva(raizes) {
	const arquivo = raizes.map((raiz) => path.join(raiz, CONFIG)).find((f) => fs.existsSync(f));
	if (!arquivo) return { problema: 'ausente' };
	let lido;
	try {
		lido = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^﻿/, ''));
	} catch {
		return { problema: 'ilegivel' };
	}
	const teste = typeof lido?.teste === 'string' ? normaliza(lido.teste) : '';
	if (!teste || ESCONDE_A_SAIDA.test(teste)) return { problema: 'comando' };
	const risco = lido.risco ?? [];
	if (!Array.isArray(risco) || risco.some((r) => typeof r !== 'string' || !r.trim())) return { problema: 'risco' };
	return { teste, risco };
}

const emPartes = (caminho) => path.posix.normalize(caminho.trim().replace(/\\/g, '/')).toLowerCase().split('/').filter((p) => p && p !== '.');

function emRisco(arquivo, risco) {
	const partes = emPartes(arquivo);
	return risco.some((r) => emPartes(r).every((p, i) => partes[i] === p));
}

const ehOTeste = (comando, teste) => Boolean(teste) && normaliza(comando) === teste;

module.exports = { CONFIG, leProva, emRisco, ehOTeste };
