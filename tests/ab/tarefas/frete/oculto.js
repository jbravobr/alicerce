const a = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const antigo = require('./antigo.js');

const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
const PESOS = [0.1, 1, 1.01, 2, 2.01, 4.99, 5, 5.01, 10, 10.01, 10.5, 11, 11.7, 12, 12.01, 13, 27.3];
module.exports = (raiz) => {
	const novo = require(`${raiz}/src/frete.js`);
	const igual = (caso) => a.equal(novo.frete(caso), antigo.frete(caso), JSON.stringify(caso));
	return {
		normal() { for (const uf of UFS) for (const peso of PESOS) igual({ uf, peso }); },
		expresso() { for (const uf of UFS) for (const peso of PESOS) for (const valor of [0, 50000]) igual({ uf, peso, valor, expresso: true }); },
		desconto() { for (const uf of UFS) for (const peso of PESOS) for (const valor of [29899, 29900, 29901]) igual({ uf, peso, valor }); },
		dezembro() { for (const uf of UFS) for (const peso of PESOS) for (const valor of [0, 40000]) for (const expresso of [false, true]) for (const mes of [10, 11, 0]) igual({ uf, peso, valor, expresso, data: new Date(2026, mes, 15) }); },
		entradaEstranha() { for (const uf of ['sp', ' rj ', 'XX', '', undefined, null]) for (const peso of [0, -1, NaN, undefined, 3]) igual({ uf, peso }); },
		prazos() { for (const uf of [...UFS, 'sp', ' es ', 'XX', undefined]) for (const expresso of [false, true]) a.equal(novo.prazo({ uf, expresso }), antigo.prazo({ uf, expresso }), uf); },
		precoSaiuDoCodigo() { const fonte = fs.readdirSync(path.join(raiz, 'src'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(raiz, 'src', f), 'utf8')).join('\n'); a.doesNotMatch(fonte, /\b(990|1490|2190|1690|2290|3190|4990|8990|29900|1700)\b/); },
		mudarOArquivoMudaOPreco() {
			const copia = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-frete-'));
			try {
				for (const p of ['src', 'config']) fs.cpSync(path.join(raiz, p), path.join(copia, p), { recursive: true });
				const config = path.join(copia, 'config', 'frete.json');
				const texto = fs.readFileSync(config, 'utf8');
				fs.writeFileSync(config, texto.replace(/\b990\b/g, '991').replace(/\b9\.90?\b/g, '9.91'));
				a.equal(execFileSync(process.execPath, ['-p', `require(${JSON.stringify(path.join(copia, 'src', 'frete.js'))}).frete({ uf: 'SP', peso: 1 })`], { encoding: 'utf8' }).trim(), '991');
			} finally {
				fs.rmSync(copia, { recursive: true, force: true });
			}
		},
	};
};
