const { temCorrecaoFechada } = require('./achado');

const ESFORCOS = ['low', 'medium', 'high', 'xhigh'];

const PAPEIS = {
	desenho: { effort: 'xhigh', escala: false },
	diagnostico: { effort: 'xhigh', escala: false },
	prosa: { effort: 'xhigh', escala: false },
	correcao: { effort: 'high', escala: true },
	localizacao: { effort: 'high', escala: false },
	mecanica: { effort: 'high', escala: false },
	verificacao: { effort: 'high', escala: false },
	revisao: { effort: 'high', escala: false },
};

const PAPEL_DO_TIPO = {
	'alicerce:comment-sicko': 'revisao',
	'alicerce:technical-writer': 'prosa',
};

const MODELO_DO_TIPO = {
	'alicerce:technical-writer': 'sonnet',
};

const CORRECAO_FECHADA = { model: 'sonnet', effort: 'medium' };
const CORRECAO_ABERTA = { model: 'opus', effort: PAPEIS.correcao.effort };

const TABELA = Object.entries(PAPEIS)
	.map(([nome, { effort, escala }]) => `${nome} (${effort}${escala ? ', aceita Escala:' : ''})`)
	.join(', ');
const COM_ESCALA = Object.keys(PAPEIS).filter((nome) => PAPEIS[nome].escala);

const DECORACAO = /[`*]/g;
const PONTUACAO_FINAL = /[\s.,;:!?]+$/;
const PAPEL = /^\s*papel\s*:\s*(.*?)\s*$/i;
const ESCALA = /^\s*escala\s*:(.*)$/i;
const TS = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g;

const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const normaliza = (celula) => String(celula ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function nega(motivo) {
	return { tipo: 'nega', motivo };
}

function define(papel, effort, escalou, effortPedido) {
	return { tipo: 'define', papel, effort, escalou, reescreveu: String(effortPedido ?? '').toLowerCase() !== effort };
}

const FALHAS_PARA_ESCALAR = 2;
const JANELA_DA_ESCALA_MS = 24 * 60 * 60 * 1000;
const FALHOU = 'falhou';

function escalaValida(texto, { linhas, ilegiveis }, agora) {
	const citados = [...new Set(texto.match(TS) || [])];
	const falhasPorFase = new Map();
	const situacao = citados.map((ts) => {
		const doTs = linhas.filter((linha) => linha.ts === ts);
		if (!doTs.length) return ilegiveis.length ? `${ts} fora dos logs legíveis` : `${ts} fora do log`;
		const quando = Date.parse(ts);
		if (!(quando <= agora && agora - quando <= JANELA_DA_ESCALA_MS)) return `${ts} fora das últimas 24 horas`;
		const falhas = doTs.filter((linha) => normaliza(linha.result) === FALHOU);
		if (!falhas.length) return `${ts} sem result falhou`;
		const fases = falhas.map((linha) => normaliza(linha.phase)).filter(Boolean);
		if (!fases.length) return `${ts} falhou sem phase`;
		for (const fase of fases) falhasPorFase.set(fase, [...(falhasPorFase.get(fase) || []), quando]);
		return `${ts} falhou na phase ${[...new Set(fases)].join(', ')}`;
	});
	for (const [fase, quandos] of falhasPorFase) {
		if (quandos.length < FALHAS_PARA_ESCALAR) continue;
		const ultima = Math.max(...quandos);
		const passou = linhas.find((linha) => normaliza(linha.phase) === fase && normaliza(linha.result) !== FALHOU && Date.parse(linha.ts) > ultima);
		if (!passou) return { valida: true, situacao };
		situacao.push(`a phase ${fase} passou em ${passou.ts}`);
	}
	return { valida: false, situacao };
}

function lePapel(prompt) {
	const [primeira = '', segunda = ''] = prompt
		.split(/\r?\n/)
		.filter((linha) => linha.trim())
		.map((linha) => linha.replace(DECORACAO, ''));
	const lido = PAPEL.exec(primeira);
	const valor = lido ? lido[1].replace(PONTUACAO_FINAL, '') : '';
	return { lido, valor, papel: semAcento(valor), segunda };
}

function decidePapel({ prompt, effortPedido, tipo, linhas, ilegiveis, agora }) {
	const { lido, valor, papel, segunda } = lePapel(prompt);
	if (!Object.hasOwn(PAPEIS, papel)) {
		const achado = !lido ? 'falta a linha Papel: na primeira linha não vazia do prompt' : valor ? `o papel ${valor} não existe` : 'a linha Papel: está vazia';
		return nega(`${achado}. A primeira linha do prompt é Papel: <papel>, e o hook define o effort pelo papel. Papéis: ${TABELA}.`);
	}
	if (Object.hasOwn(PAPEL_DO_TIPO, tipo) && PAPEL_DO_TIPO[tipo] !== papel) {
		return nega(`o agente ${tipo} roda com Papel: ${PAPEL_DO_TIPO[tipo]}, não com ${papel}.`);
	}
	const regra = PAPEIS[papel];

	const escala = ESCALA.exec(segunda);
	if (escala && !regra.escala) {
		return nega(`o papel ${papel} não aceita Escala:. Só ${COM_ESCALA.join(', ')} escala.`);
	}
	if (escala) {
		const { valida, situacao } = escalaValida(escala[1], { linhas, ilegiveis }, agora);
		if (!valida) {
			return nega(`Escala: precisa citar o ts de ${FALHAS_PARA_ESCALAR} linhas do log de decisões, das últimas 24 horas, com result falhou e a mesma phase, que é o mesmo gate, sem linha mais nova da phase com outro result. Citados: ${situacao.join('; ') || 'nenhum'}.${ilegiveis.length ? ` Logs ilegíveis: ${ilegiveis.join('; ')}.` : ''}`);
		}
	}

	const passo = ESFORCOS.indexOf(regra.effort) + (escala ? 1 : 0);
	return define(papel, ESFORCOS[Math.min(passo, ESFORCOS.length - 1)], Boolean(escala), effortPedido);
}

function rotaDaCorrecao(prompt, reprovada) {
	if (!temCorrecaoFechada(prompt)) return { ...CORRECAO_ABERTA, motivo: 'correção em aberto, Correção ou Teste sem código entre crases, ou achado fora do formato' };
	if (reprovada) return { ...CORRECAO_ABERTA, motivo: 'a revisão reprovou a última correção' };
	return { ...CORRECAO_FECHADA, motivo: 'correção fechada' };
}

const ORDEM = [...ESFORCOS, 'max'];
const temEsforcoDoPapel = (papel, effort) => !effort || effort.split('+').every((e) => ORDEM.indexOf(e) >= ORDEM.indexOf(PAPEIS[papel].effort));

module.exports = { PAPEIS, MODELO_DO_TIPO, decidePapel, lePapel, rotaDaCorrecao, temEsforcoDoPapel };
