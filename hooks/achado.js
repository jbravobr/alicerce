const CAMPOS = { local: 'Local', comando: 'Comando', saida: 'Saída', correcao: 'Correção', teste: 'Teste', gravidade: 'Gravidade' };
const GRAVIDADES = ['nenhuma', 'baixa', 'media', 'alta'];
const TITULO = /^(#{1,6})\s+(.*)$/;
const NOMES = 'local|comando|sa[ií]da|corre[cç][aã]o|teste|gravidade';
const CAMPO = new RegExp(`^[^\\p{L}\\n]*(${NOMES})[\\s*_\`]*:(?:[\\s*_]|\`(?=[\\s*_]|$))*(.*)$`, 'iu');
const MARCA = /`{3,}|~{3,}/g;
const ABRE = new RegExp(`^([^\\p{L}\`~]*(?:(?:${NOMES})[\\s*_]*:[\\s*_]*)?)(\`{3,}|~{3,})[^\\s\`~]*\\s*$`, 'iu');
const FECHA = /^[^\p{L}`~]*(`{3,}|~{3,})\s*$/u;
const GRAVE_SOLTA = /gravidade[\s*_`]*:[\s*_`]*(?:alta|m[eé]dia)(?!\p{L})/iu;
const EM_ABERTO = /(?<!\p{L})em[\s*_]+aberto(?!\p{L})/iu;
const SEM_VALOR = /^[^\p{L}]*(?:$|(?:nenhuma?|nada|n[ãa]o|sem|abert[ao]|a (?:definir|decidir)|pendente|depende|n\/a)(?!\p{L}))/iu;
const CITA_CODIGO = /`[^`]+`|\[bloco\]/;

const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const gravidadeDe = (valor = '') => GRAVIDADES.indexOf(semAcento(valor).replace(/[\s*_`.]/g, ''));

const ehTituloDeAchado = (linha) => /^[^\p{L}]*achado(?!\p{L})/iu.test(TITULO.exec(linha)?.[2] ?? '');

function semBlocos(texto) {
	const linhas = [];
	const problemas = new Set();
	let aberta = null;
	for (const linha of texto.replace(/\r\n/g, '\n').split('\n')) {
		if (aberta) {
			if (FECHA.exec(linha)?.[1].startsWith(aberta)) aberta = null;
			else if (ehTituloDeAchado(linha) || semAcento(CAMPO.exec(linha)?.[1] ?? '') === 'correcao') problemas.add('há um "### Achado" ou uma Correção: dentro de um bloco de código');
			continue;
		}
		const abre = ABRE.exec(linha);
		if (abre) {
			aberta = abre[2];
			linhas.push(`${abre[1]}[bloco]`);
			continue;
		}
		if ((linha.match(MARCA) || []).length % 2) problemas.add('há uma marca de bloco de código no meio de uma frase. Abra o bloco no começo da linha ou logo depois do nome do campo, e cite a marca por extenso. Na abertura só cabe o nome da linguagem, colado à marca');
		linhas.push(linha);
	}
	if (aberta) problemas.add('há um bloco de código sem fechamento');
	return { linhas, problemas };
}

function leRelatorio(texto) {
	const { linhas, problemas } = semBlocos(String(texto).normalize('NFC'));
	const achados = [];
	const resumos = [];
	let atual = null;
	let campo = null;
	for (const linha of linhas) {
		const lido = CAMPO.exec(linha);
		const titulo = TITULO.exec(linha);
		const solta = titulo ? linha : semAcento(lido?.[1] ?? '') === 'gravidade' ? '' : linha.replace(/`([^`]*)`/g, (_, dentro) => (/gravidade/i.test(dentro) ? '' : dentro));
		if (GRAVE_SOLTA.test(solta)) problemas.add('há Gravidade: alta ou média num título ou no meio de um texto. Ponha o defeito sob "### Achado", com os seis campos, ou cite a frase entre crases');
		if (titulo) {
			const nivel = titulo[1].length;
			if (ehTituloDeAchado(linha)) achados.push((atual = { titulo: titulo[2].trim(), nivel, campos: {} }));
			else if (atual && nivel <= atual.nivel) atual = null;
			campo = null;
			continue;
		}
		if (!lido) {
			if (atual && campo) atual.campos[campo] = `${atual.campos[campo]} ${linha.trim()}`.trim();
			continue;
		}
		const nome = semAcento(lido[1]);
		if (atual && atual.campos[nome] === undefined) {
			atual.campos[nome] = lido[2].trim();
			campo = nome === 'gravidade' ? null : nome;
		} else if (nome === 'gravidade') {
			resumos.push(gravidadeDe(lido[2]));
			campo = null;
		} else if (atual) problemas.add(`"${atual.titulo}" repete ${CAMPOS[nome]}:. Um achado novo abre com "### Achado", e saída colada vai em bloco de código`);
		else if (['local', 'saida', 'correcao'].includes(nome)) problemas.add(`há ${CAMPOS[nome]}: fora de um título "### Achado"`);
	}
	if (resumos.length > 1) problemas.add('há mais de uma linha Gravidade: fora dos achados');
	return { achados, resumos, problemas: [...problemas] };
}

const camposQueFaltam = ({ campos }) => Object.keys(CAMPOS).filter((nome) => (nome === 'gravidade' ? gravidadeDe(campos.gravidade) < 1 : !campos[nome]));

function faltasDoRelatorio({ achados, resumos, problemas }) {
	const incompletos = achados.flatMap((a) => {
		const nomes = camposQueFaltam(a).map((nome) => (nome === 'gravidade' && a.campos.gravidade ? 'Gravidade igual a alta, média ou baixa, sem comentário' : CAMPOS[nome]));
		return nomes.length ? [`"${a.titulo}" sem ${nomes.join(', ')}`] : [];
	});
	const faltas = [...problemas, ...incompletos];
	const [declarada = -1] = resumos;
	const pior = Math.max(0, ...achados.map((a) => gravidadeDe(a.campos.gravidade)));
	if (declarada < 0) faltas.push('falta a última linha Gravidade: alta, média, baixa ou nenhuma, fora dos achados e sem comentário');
	else if (declarada !== pior && achados.every((a) => gravidadeDe(a.campos.gravidade) > 0)) faltas.push(achados.length ? 'a última linha Gravidade: não é a pior gravidade dos achados' : 'a última linha declara gravidade, e nenhum achado está sob um título "### Achado"');
	return faltas;
}

function ehLeve(texto) {
	const lido = leRelatorio(texto);
	return !faltasDoRelatorio(lido).length && lido.resumos[0] <= GRAVIDADES.indexOf('baixa');
}

const temValorConcreto = (valor) => !SEM_VALOR.test(valor) && CITA_CODIGO.test(valor);

function temCorrecaoFechada(prompt) {
	const { achados, problemas } = leRelatorio(prompt);
	if (EM_ABERTO.test(prompt) || problemas.length || !achados.length) return false;
	return achados.every((a) => !camposQueFaltam(a).length && temValorConcreto(a.campos.correcao) && temValorConcreto(a.campos.teste));
}

const textoDe = (conteudo) => (typeof conteudo === 'string' ? conteudo : Array.isArray(conteudo) ? conteudo.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('\n') : '');

function respostasDasEntregas(entradas) {
	const ids = new Set(chamadasDeEntrega(entradas).map((b) => b.id));
	return entradas
		.filter((e) => e.type === 'user' && Array.isArray(e.message?.content))
		.flatMap((e) => e.message.content)
		.filter((b) => b?.type === 'tool_result' && ids.has(b.tool_use_id))
		.map((b) => {
			const texto = textoDe(b.content);
			return { id: b.tool_use_id, erro: b.is_error === true, entregue: b.is_error !== true && !/"success"\s*:\s*false/.test(texto), texto };
		});
}

function entregasDe(entradas) {
	const falhas = new Set(respostasDasEntregas(entradas).filter((r) => !r.entregue).map((r) => r.id));
	return chamadasDeEntrega(entradas).filter((b) => !falhas.has(b.id));
}

function chamadasDeEntrega(entradas) {
	return entradas
		.filter((e) => e.type === 'assistant' && Array.isArray(e.message?.content))
		.flatMap((e) => e.message.content)
		.filter((b) => b?.type === 'tool_use' && b.name === 'SubagentHandback');
}

function relatorioDe(entradas) {
	const entrega = entregasDe(entradas).at(-1);
	if (entrega) return String(entrega.input?.message ?? '');
	const textos = entradas.filter((e) => e.type === 'assistant' && Array.isArray(e.message?.content)).flatMap((e) => e.message.content).filter((b) => b?.type === 'text' && b.text?.trim());
	return String(textos.at(-1)?.text ?? '');
}

module.exports = { leRelatorio, faltasDoRelatorio, ehLeve, temCorrecaoFechada, respostasDasEntregas, entregasDe, relatorioDe, textoDe };
