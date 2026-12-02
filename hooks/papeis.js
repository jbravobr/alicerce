// O papel de um subagente decide o esforço dele. Esta tabela é a fonte única:
// o guard.js impõe o effort que sai dela, e a tabela da seção Subagentes de
// regras/sessao-2.md repete os mesmos valores, conferidos por teste.
//
// decidePapel(prompt, effortPedido, linhasDoLog) devolve uma destas:
//   { tipo: 'nega', motivo }
//   { tipo: 'define', papel, effort, escalou, reescreveu }
// linhasDoLog: [{ ts, phase, result }], as linhas dos logs de decisões.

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

const TABELA = Object.entries(PAPEIS)
	.map(([nome, { effort, escala }]) => `${nome} (${effort}${escala ? ', aceita Escala:' : ''})`)
	.join(', ');
const COM_ESCALA = Object.keys(PAPEIS).filter((nome) => PAPEIS[nome].escala);

const PAPEL = /^\s*papel\s*:\s*(.*?)\s*$/i;
const ESCALA = /^\s*escala\s*:(.*)$/im;
const TS = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g;

const semAcento = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const normaliza = (celula) => String(celula ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function nega(motivo) {
	return { tipo: 'nega', motivo };
}

// A escala vale quando dois ts citados distintos têm, no log, uma linha com
// result falhou na mesma phase: duas rodadas que falharam no mesmo gate.
function escalaValida(texto, linhasDoLog) {
	const citados = [...new Set(texto.match(TS) || [])];
	const ocorrencias = new Map();
	const situacao = citados.map((ts) => {
		const linhas = linhasDoLog.filter((linha) => linha.ts === ts);
		const falhas = linhas.filter((linha) => normaliza(linha.result) === 'falhou');
		const fases = new Set(falhas.map((linha) => normaliza(linha.phase)));
		for (const fase of fases) ocorrencias.set(fase, (ocorrencias.get(fase) || 0) + 1);
		if (!linhas.length) return `${ts} fora do log`;
		if (!falhas.length) return `${ts} sem result falhou`;
		return `${ts} falhou na phase ${[...fases].join(', ')}`;
	});
	return { valida: [...ocorrencias.values()].some((n) => n >= 2), situacao };
}

function decidePapel(prompt, effortPedido, linhasDoLog) {
	const primeira = prompt.split(/\r?\n/).find((linha) => linha.trim()) || '';
	const lido = PAPEL.exec(primeira);
	const papel = lido ? semAcento(lido[1]) : '';
	if (!Object.hasOwn(PAPEIS, papel)) {
		const achado = !lido ? 'falta a linha Papel: na primeira linha não vazia do prompt' : lido[1] ? `o papel ${lido[1]} não existe` : 'a linha Papel: está vazia';
		return nega(`${achado}. A primeira linha do prompt é Papel: <papel>, e o hook define o effort pelo papel. Papéis: ${TABELA}.`);
	}
	const regra = PAPEIS[papel];

	const escala = ESCALA.exec(prompt);
	if (escala && !regra.escala) {
		return nega(`o papel ${papel} não aceita Escala:. Só ${COM_ESCALA.join(', ')} escala.`);
	}
	if (escala) {
		const { valida, situacao } = escalaValida(escala[1], linhasDoLog);
		if (!valida) {
			return nega(`Escala: precisa citar o ts de duas linhas do log de decisões com result falhou e a mesma phase, que é o mesmo gate. Citados: ${situacao.join('; ') || 'nenhum'}.`);
		}
	}

	const passo = ESFORCOS.indexOf(regra.effort) + (escala ? 1 : 0);
	const effort = ESFORCOS[Math.min(passo, ESFORCOS.length - 1)];
	const reescreveu = String(effortPedido ?? '').toLowerCase() !== effort;
	return { tipo: 'define', papel, effort, escalou: Boolean(escala), reescreveu };
}

module.exports = { PAPEIS, decidePapel };
