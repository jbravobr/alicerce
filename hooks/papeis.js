// O papel de um subagente decide o esforço dele. Esta tabela é a fonte única:
// o guard.js impõe o effort que sai dela, e a tabela da seção Subagentes de
// regras/sessao-2.md repete os mesmos valores, conferidos por teste.
//
// decidePapel(prompt, effortPedido, tsDoLog) devolve uma destas:
//   { tipo: 'nega', motivo }
//   { tipo: 'define', papel, effort, escalou, reescreveu }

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

function nega(motivo) {
	return { tipo: 'nega', motivo };
}

function decidePapel(prompt, effortPedido, tsDoLog) {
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
		const doLog = new Set(tsDoLog);
		const citados = [...new Set(escala[1].match(TS) || [])];
		const achados = citados.filter((ts) => doLog.has(ts));
		if (achados.length < 2) {
			return nega(`Escala: precisa citar o ts de duas linhas distintas do log de decisões que registram as falhas no mesmo gate. Citados: ${citados.join(', ') || 'nenhum'}. Achados no log: ${achados.join(', ') || 'nenhum'}.`);
		}
	}

	const passo = ESFORCOS.indexOf(regra.effort) + (escala ? 1 : 0);
	const effort = ESFORCOS[Math.min(passo, ESFORCOS.length - 1)];
	const reescreveu = String(effortPedido ?? '').toLowerCase() !== effort;
	return { tipo: 'define', papel, effort, escalou: Boolean(escala), reescreveu };
}

module.exports = { PAPEIS, decidePapel };
