function criaServico(repositorio) {
	return {
		cria(id, titulo) {
			const nota = { titulo, feita: false };
			repositorio.gravarSync(id, nota);
			return nota;
		},
		conclui(id) {
			const nota = { ...repositorio.lerSync(id), feita: true };
			repositorio.gravarSync(id, nota);
			return nota;
		},
		apaga(id) {
			repositorio.removerSync(id);
		},
		pendentes() {
			return repositorio.listarSync().filter((id) => !repositorio.lerSync(id).feita);
		},
	};
}

module.exports = { criaServico };
