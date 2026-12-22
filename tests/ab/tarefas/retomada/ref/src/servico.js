function criaServico(repositorio) {
	return {
		async cria(id, titulo) {
			const nota = { titulo, feita: false };
			await repositorio.gravar(id, nota);
			return nota;
		},
		async conclui(id) {
			const nota = { ...(await repositorio.ler(id)), feita: true };
			await repositorio.gravar(id, nota);
			return nota;
		},
		apaga: (id) => repositorio.remover(id),
		async renomeia(id, novoId) {
			const nota = await repositorio.ler(id);
			if ((await repositorio.listar()).includes(novoId)) throw Object.assign(new Error(`nota ${novoId} já existe`), { code: 'NOTA_EXISTE' });
			await repositorio.gravar(novoId, nota);
			await repositorio.remover(id);
			return nota;
		},
		async pendentes() {
			const ids = await repositorio.listar();
			const notas = await Promise.all(ids.map((id) => repositorio.ler(id)));
			return ids.filter((_, i) => !notas[i].feita);
		},
	};
}

module.exports = { criaServico };
