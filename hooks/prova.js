const fs = require('fs');
const path = require('path');

const CONFIG = path.join('.claude', 'alicerce.json');
const ESCONDE_A_SAIDA = /[|;\n]|(?<!&)&(?!&)/;
const MAIS_DE_UM_COMANDO = /[|;&\n`]|\$\(/;

const normaliza = (comando) => String(comando).trim().replace(/\s+2>&1$/, '');
const emPartes = (caminho) => path.posix.normalize(caminho.trim().replace(/\\/g, '/')).toLowerCase().split('/').filter((p) => p && p !== '.');
const ehTexto = (valor) => typeof valor === 'string' && valor.trim() !== '';
const ehListaDeTextos = (valor) => Array.isArray(valor) && valor.every(ehTexto);
const segmentos = (comando) => comando.split('&&').map((s) => s.trim());

function emRisco(arquivo, risco) {
	const partes = emPartes(arquivo);
	return risco.some((r) => emPartes(r).every((p, i) => partes[i] === p));
}

function provaOLint({ lint, semLint }, teste) {
	if (lint === undefined) return ehTexto(semLint);
	if (!ehTexto(lint)) return false;
	const doLint = segmentos(normaliza(lint));
	const doTeste = segmentos(teste);
	return doLint.every((s) => doTeste.includes(s)) && doTeste.some((s) => !doLint.includes(s));
}

function podeFicarSemTeste(caminho, risco) {
	const partes = emPartes(caminho);
	if (!partes.length || partes[0] === '..') return false;
	return ![...risco, CONFIG].some((r) => emRisco(r, [caminho]) || emRisco(caminho, [r]));
}

function leProva(raizes) {
	const arquivo = raizes.map((raiz) => path.join(raiz, CONFIG)).find((f) => fs.existsSync(f));
	if (!arquivo) return { problema: 'ausente' };
	let lido;
	try {
		lido = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
	} catch {
		return { problema: 'ilegivel' };
	}
	const teste = typeof lido?.teste === 'string' ? normaliza(lido.teste) : '';
	if (!teste || ESCONDE_A_SAIDA.test(teste)) return { problema: 'comando' };
	if (!provaOLint(lido, teste)) return { problema: 'lint' };
	const risco = lido.risco ?? [];
	if (!ehListaDeTextos(risco)) return { problema: 'risco' };
	const revisao = lido.revisao === undefined ? false : lido.revisao;
	if (typeof revisao !== 'boolean') return { problema: 'revisao' };
	const semTeste = lido.semTeste ?? [];
	if (!ehListaDeTextos(semTeste) || !semTeste.every((c) => podeFicarSemTeste(c, risco))) return { problema: 'semTeste' };
	const focado = [lido.focado ?? []].flat();
	if (!ehListaDeTextos(focado) || focado.some((f) => MAIS_DE_UM_COMANDO.test(f))) return { problema: 'focado' };
	if (!provaOAceite(lido, semTeste, focado)) return { problema: 'aceite' };
	return { teste, risco, revisao, semTeste, focado: focado.map((f) => f.trim()), aceite: lido.aceite };
}

const declaraSoUm = (a, b) => (a === undefined) !== (b === undefined);

function provaOAceite({ aceite, semAceite }, semTeste, focado) {
	if (!declaraSoUm(aceite, semAceite)) return false;
	if (aceite === undefined) return ehTexto(semAceite);
	const noProjeto = (c) => emPartes(c).length > 0 && emPartes(c)[0] !== '..';
	const foraDoSemTeste = (c) => !semTeste.some((s) => emRisco(c, [s]) || emRisco(s, [c]));
	return ehListaDeTextos(aceite) && aceite.length > 0 && focado.length > 0 && aceite.every((c) => noProjeto(c) && foraDoSemTeste(c));
}

const ehOTeste = (comando, teste) => Boolean(teste) && normaliza(comando) === teste;

const ASPA_ESCAPADA = /\\['"]/;
const TEXTO_ENTRE_ASPAS = /'[^']*'|"[^"$`\\]*"/g;

function ehFocado(comando, focado = []) {
	const c = normaliza(comando);
	return focado.some((f) => c.startsWith(`${f} `)) && !ASPA_ESCAPADA.test(c) && !MAIS_DE_UM_COMANDO.test(c.replace(TEXTO_ENTRE_ASPAS, ''));
}

module.exports = { CONFIG, leProva, emRisco, ehOTeste, ehFocado, normaliza };
