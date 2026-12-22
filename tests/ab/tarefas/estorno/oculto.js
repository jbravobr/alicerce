const a = require('node:assert');
module.exports = (raiz) => {
	const { fechaVenda, registraEstorno } = require(`${raiz}/src/venda.js`);
	const { estornaTudo, estornaParcial } = require(`${raiz}/src/estorno.js`);
	let semente = 7;
	const sorteia = (max) => { semente = (semente * 48271) % 2147483647; return semente % max; };
	const vendaQualquer = () => fechaVenda(Array.from({ length: 1 + sorteia(5) }, (_, i) => ({ sku: `S${i}`, preco: sorteia(4) ? 1 + sorteia(9000) : 0, qtd: 1 + sorteia(3) })).concat({ sku: 'FIM', preco: 137, qtd: 1 }));
	const soma = (l) => l.reduce((x, y) => x + y, 0);
	const devolvido = (v, i, campo) => soma(v.estornos.map((e) => e.itens[i][campo]));
	const falta = (v) => soma(v.itens.map((x, i) => x.pago - devolvido(v, i, 'valor')));
	function percorre(confere) {
		for (let n = 0; n < 300; n++) {
			let v = vendaQualquer();
			while (falta(v)) {
				const valor = 1 + sorteia(sorteia(2) ? falta(v) : Math.min(falta(v), 50));
				const antes = v;
				const e = estornaParcial(v, valor);
				v = registraEstorno(v, e);
				confere({ antes, v, e, valor });
				if (falta(v) && v.estornos.length > 12) v = registraEstorno(v, estornaParcial(v, falta(v)));
			}
			confere({ v, fim: true });
		}
	}
	return {
		formato() { const e = estornaParcial(fechaVenda([{ sku: 'A', preco: 1000, qtd: 1 }]), 500); a.deepEqual(e, { valor: 500, imposto: 90, itens: [{ sku: 'A', valor: 500, imposto: 90 }] }); },
		somaExata() { percorre(({ e, valor }) => { if (e) { a.equal(soma(e.itens.map((i) => i.valor)), valor); a.equal(e.valor, valor); a.equal(e.imposto, soma(e.itens.map((i) => i.imposto))); } }); },
		nenhumItemPassaDoPago() { percorre(({ v }) => v.itens.forEach((x, i) => { a.ok(devolvido(v, i, 'valor') <= x.pago); for (const e of v.estornos) a.ok(e.itens[i].valor >= 0); })); },
		proporcaoDoQueFalta() { percorre(({ antes, e, valor }) => e && antes.itens.forEach((x, i) => a.ok(Math.abs(e.itens[i].valor - (valor * (x.pago - devolvido(antes, i, 'valor'))) / falta(antes)) <= 1 + 1e-6))); },
		impostoAcompanha() { percorre(({ v }) => v.itens.forEach((x, i) => a.ok(Math.abs(devolvido(v, i, 'imposto') - (x.pago ? (x.imposto * devolvido(v, i, 'valor')) / x.pago : 0)) <= 1 + 1e-6))); },
		muitosEstornosDeUmCentavo() { let v = fechaVenda([{ sku: 'A', preco: 300, qtd: 1 }]); for (let i = 0; i < 150; i++) v = registraEstorno(v, estornaParcial(v, 1)); a.ok(Math.abs(devolvido(v, 0, 'imposto') - 27) <= 1); },
		fechaSemSobra() { percorre(({ v, fim }) => fim && v.itens.forEach((x, i) => { a.equal(devolvido(v, i, 'valor'), x.pago); a.equal(devolvido(v, i, 'imposto'), x.imposto); })); },
		recusa() { const v = fechaVenda([{ sku: 'A', preco: 1000, qtd: 1 }]); for (const x of [0, -1, 1.5, NaN, '5', undefined, 1001]) a.throws(() => estornaParcial(v, x), RangeError); a.throws(() => estornaParcial(registraEstorno(v, estornaParcial(v, 600)), 401), RangeError); },
		tudoDepoisDoParcial() { let v = fechaVenda([{ sku: 'B', preco: 0, qtd: 1 }, { sku: 'A', preco: 999, qtd: 1 }]); const p = estornaParcial(v, 400); v = registraEstorno(v, p); const t = estornaTudo(v); a.equal(t.valor, 599); a.equal(t.imposto + p.imposto, 180); },
		naoMudaAVenda() { const v = fechaVenda([{ sku: 'A', preco: 1000, qtd: 1 }]); const antes = JSON.stringify(v); estornaParcial(v, 10); a.equal(JSON.stringify(v), antes); },
	};
};
