const a = require('node:assert');
module.exports = (raiz) => {
	const f = (x) => require(raiz + '/src/csv.js').exportarCsv(x); const h = 'id;cliente;total\r\n';
	return {
		vazia() { a.equal(f([]), h); }, simples() { a.equal(f([{ id: 1, cliente: 'Ana', total: 0 }]), h + '1;Ana;0\r\n'); },
		escapa() { a.equal(f([{ id: 1, cliente: 'A;"B"\nC', total: 2 }]), h + '1;"A;""B""\nC";2\r\n'); }, cr() { a.equal(f([{ id: 1, cliente: 'A\rB', total: 2 }]), h + '1;"A\rB";2\r\n'); },
		nulos() { a.equal(f([{ id: 1, cliente: null }]), h + '1;;\r\n'); },
	};
};
