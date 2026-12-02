// Hook Stop. Uma sessão que editou arquivos do projeto termina com pelo menos
// uma linha sua no log de decisões (decisions.tsv ou .audit/*.tsv), fora a
// linha start. Sem ela, bloqueia a parada uma vez e diz por quê. Na segunda
// tentativa (stop_hook_active), deixa parar e avisa o usuário.
// Qualquer falha de leitura libera a parada: o hook nunca prende a sessão.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto, logsDe } = require('./logs');

const FASE_DO_HOOK = 'registro-automático';

function sai(objeto) {
	if (objeto) process.stdout.write(JSON.stringify(objeto));
	process.exit(0);
}

function linhasJson(arquivo) {
	return fs
		.readFileSync(arquivo, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((l) => {
			try {
				return JSON.parse(l);
			} catch {
				return null;
			}
		})
		.filter(Boolean);
}

function dentroDe(raiz, arquivo) {
	const alvo = path.resolve(raiz, arquivo);
	const rel = path.relative(raiz, alvo);
	return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// As linhas de um log, sem o cabeçalho, cada uma com as seis colunas pelo nome.
function linhasDoLog(arquivo) {
	return fs
		.readFileSync(arquivo, 'utf8')
		.split('\n')
		.slice(1)
		.map((l) => l.split('\t'))
		.filter((c) => c.length >= 6)
		.map(([ts, fase, decisao, porque, evidencia, resultado]) => ({ ts, fase, decisao, porque, evidencia, resultado }));
}

// As linhas desta sessão num log: cada trecho começa numa linha start cuja evidência
// cita a sessão e termina na próxima start de outra execução, como na skill
// show-me-your-work. Sem start desta sessão no log, valem as linhas desde o início
// do transcript.
function linhasDaSessao(linhas, sessao, inicio) {
	const cita = (linha) => Boolean(sessao) && new RegExp(`(^|[^\\w-])${sessao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w-])`).test(linha.evidencia);
	if (!linhas.some((l) => l.fase === 'start' && cita(l))) return linhas.filter((c) => c.fase !== 'start' && Date.parse(c.ts) >= inicio);
	let dentro = false;
	return linhas.filter((l) => {
		if (l.fase === 'start') dentro = cita(l);
		return dentro && l.fase !== 'start';
	});
}

function pendencias(todas, daSessao) {
	const fecha = (d, c) => d !== c && d.fase !== 'start' && Date.parse(d.ts) >= Date.parse(c.ts) && [d.fase, d.decisao, d.porque, d.evidencia, d.resultado].join('\t').includes(c.ts);
	return daSessao.filter((c) => c.resultado.trim().toLowerCase() === 'open' && !todas.some((d) => fecha(d, c)));
}

const PLAYBOOK_DA_NOTA = path.join(__dirname, '..', 'playbooks', 'pause-safely.md');
const MARCADOR = /^\W*fase atual\s*:\s*(.+?)\s*$/imu;
const FASE_SEGURA = /^[\p{L}\p{N} ._-]{1,40}$/u;
const TS_SEGURO = /^[\dT:.Z+-]{1,40}$/;
const normalizaFase = (fase) => fase.trim().replace(/\s+/g, ' ').toLowerCase();
const instante = (linha) => {
	const ts = Date.parse(linha.ts);
	return Number.isNaN(ts) ? -Infinity : ts;
};

function estadoDaNota(caminho) {
	if (!fs.existsSync(caminho)) return { tipo: 'ausente' };
	const marcador = MARCADOR.exec(fs.readFileSync(caminho, 'utf8'));
	if (!marcador) return { tipo: 'sem-marcador' };
	const fase = marcador[1].replace(/^[*`\s]+|[*`\s.]+$/g, '');
	return ['concluído', 'concluido'].includes(normalizaFase(fase)) ? { tipo: 'concluida', gravadaEm: fs.statSync(caminho).mtimeMs } : { tipo: 'ativa', fase };
}

function nomeDaFase({ ts, fase }) {
	if (FASE_SEGURA.test(fase)) return `\`${fase}\``;
	return TS_SEGURO.test(ts) ? `a fase da linha de \`${ts}\` do log` : 'a fase da linha mais nova desta sessão no log';
}

const PEDIDO_DA_NOTA = {
	ausente: (maisNova, fasesDistintas) => fasesDistintas >= 2 && 'Esta sessão trabalhou em mais de uma fase e ainda não tem nota de retomada. Crie a nota antes de parar.',
	concluida: (maisNova, fasesDistintas, estado, ultimaDecisao) => fasesDistintas >= 2 && estado.gravadaEm < ultimaDecisao && 'A nota de retomada marca o trabalho como concluído, mas esta sessão gravou no log depois da nota, em mais de uma fase. Se o trabalho terminou, grave a nota de novo depois da última linha do log. Senão, reescreva a nota para o trabalho atual antes de parar.',
	ativa: (maisNova, fasesDistintas, estado) => normalizaFase(estado.fase) !== normalizaFase(maisNova.fase) && 'A linha `Fase atual:` da nota de retomada não traz a fase da linha mais nova desta sessão no log de decisões. Atualize a nota antes de parar.',
	'sem-marcador': () => 'A nota de retomada não tem a linha `Fase atual: <fase>`. Acrescente essa linha antes de parar.',
};

function cobrancaDaNota(maisNova, fasesDistintas, estado, ultimaDecisao) {
	const pedido = PEDIDO_DA_NOTA[estado.tipo](maisNova, fasesDistintas, estado, ultimaDecisao);
	return pedido ? `${pedido} A fase atual é ${nomeDaFase(maisNova)}.` : null;
}

// `symbolic-ref` dá o nome também numa branch ainda sem commit.
function slugDaNota(raiz, sessao) {
	let branch = '';
	if (fs.existsSync(path.join(raiz, '.git'))) {
		try {
			branch = execFileSync('git', ['symbolic-ref', '--short', '-q', 'HEAD'], { cwd: raiz, encoding: 'utf8', stdio: 'pipe', timeout: 3000 }).trim();
		} catch (erro) {
			if (erro.status !== 1) throw erro;
		}
	}
	const slug = branch ? branch.slice(branch.lastIndexOf('/') + 1) : `sessao-${sessao.slice(0, 8)}`;
	return slug.replace(/[^\p{L}\p{N}._-]/gu, '-');
}

function registrouDesde(raiz, inicio) {
	return logsDe(raiz).some((f) => linhasDoLog(f).some((c) => c.fase !== 'start' && Date.parse(c.ts) >= inicio));
}

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch (erro) {
	sai({ systemMessage: `alicerce stop: entrada ilegível, o registro desta sessão não foi conferido (${erro.message})` });
}

try {
	const raiz = raizDoProjeto(evento.cwd || process.cwd());
	if (!evento.transcript_path || !fs.existsSync(evento.transcript_path)) sai();
	const entradas = linhasJson(evento.transcript_path);
	// Sem espalhar a lista em Math.min: um transcript longo estoura a pilha.
	const inicio = entradas.reduce((menor, e) => Math.min(menor, Date.parse(e.timestamp) || Infinity), Infinity);
	if (!Number.isFinite(inicio)) sai();

	// O coordenador é dono do trabalho dos subagentes: as edições deles contam.
	// Os transcripts ficam em <transcript sem .jsonl>/subagents/.
	const pastaSub = path.join(evento.transcript_path.replace(/\.jsonl$/, ''), 'subagents');
	let deSubagentes = [];
	try {
		deSubagentes = fs.readdirSync(pastaSub).filter((f) => f.endsWith('.jsonl')).flatMap((f) => linhasJson(path.join(pastaSub, f)));
	} catch {
		// Sessão sem subagentes.
	}
	const editados = new Set();
	for (const e of [...entradas, ...deSubagentes]) {
		for (const b of Array.isArray(e.message?.content) ? e.message.content : []) {
			const arquivo = String(b.input?.file_path || b.input?.notebook_path || '');
			if (b.type === 'tool_use' && ['Edit', 'Write', 'NotebookEdit'].includes(b.name) && dentroDe(raiz, arquivo)) {
				editados.add(path.relative(raiz, path.resolve(raiz, arquivo)));
			}
		}
	}
	const semRegistro = editados.size > 0 && !registrouDesde(raiz, inicio);

	const script = path.join(__dirname, '..', 'scripts', 'log.js');
	const log = path.join(raiz, 'decisions.tsv');
	const comando = `node ${script} ${log} <phase> <decision> <why> <evidence> <result>`;
	if (evento.stop_hook_active) {
		if (!semRegistro) sai();
		// O modelo não registrou: o hook deixa a trilha e uma pendência para a próxima sessão.
		const lista = [...editados].slice(0, 5).join(', ') + (editados.size > 5 ? ` e mais ${editados.size - 5}` : '');
		try {
			execFileSync(process.execPath, [script, log, FASE_DO_HOOK, 'sessão terminou sem registrar as próprias decisões', `editou ${lista}`, `sessão ${evento.session_id || 'desconhecida'}`, 'open'], { stdio: 'pipe', timeout: 20000 });
		} catch (erro) {
			sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões, e o hook não deu para gravar a linha open no ${log}: ${String(erro.stderr || erro.message).trim().split('\n')[0]}` });
		}
		sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões. O hook gravou uma linha open no ${log}.` });
	}
	const motivos = [];
	if (semRegistro) motivos.push(`Esta sessão editou arquivos de ${raiz} e não gravou nenhuma linha no log de decisões. Registre as decisões e os checkpoints desta sessão antes de parar, com: ${comando}`);
	const sessao = String(evento.session_id || '');
	const logs = logsDe(raiz).map(linhasDoLog);
	const daSessao = logs.flatMap((linhas) => linhasDaSessao(linhas, sessao, inicio));
	const abertas = pendencias(logs.flat(), daSessao);
	if (abertas.length) {
		const lista = abertas.slice(0, 10).map((c) => `- ${c.ts}: ${c.decisao.slice(0, 60)}`).join('\n') + (abertas.length > 10 ? `\ne mais ${abertas.length - 10}` : '');
		motivos.push(`Esta sessão deixou ${abertas.length} pendência(s) sem fechamento no log de decisões:\n${lista}\nFeche cada uma com uma linha nova que cite o ts completo dela na coluna evidence. Uma pendência adiada de verdade também recebe uma linha, que cita o ts e diz para quando foi adiada. Grave com: ${comando}`);
	}
	let aviso;
	try {
		const proprias = daSessao.filter((l) => l.fase !== FASE_DO_HOOK && l.fase.trim());
		if (sessao && proprias.length) {
			const maisNova = proprias.reduce((a, b) => (instante(b) >= instante(a) ? b : a));
			const fasesDistintas = new Set(proprias.map((l) => normalizaFase(l.fase))).size;
			const caminho = path.join(raiz, '.audit', `${slugDaNota(raiz, sessao)}-resume.md`);
			const ultimaDecisao = proprias.some((l) => instante(l) === -Infinity) ? Infinity : instante(maisNova);
			const pedido = cobrancaDaNota(maisNova, fasesDistintas, estadoDaNota(caminho), ultimaDecisao);
			if (pedido) motivos.push(`${pedido} A nota fica em \`${caminho}\`. Siga o passo 4 do playbook ${PLAYBOOK_DA_NOTA}: a nota precisa da linha \`Fase atual: <fase>\`, com a fase escrita como na coluna phase do log, e essa linha vira \`Fase atual: concluído\` quando o trabalho termina. Depois de um /clear, o usuário retoma o trabalho com /alicerce:retomar.`);
		}
	} catch (erro) {
		aviso = `alicerce stop: a nota de retomada não foi conferida (${erro.message})`;
	}
	if (motivos.length) sai({ decision: 'block', reason: motivos.join('\n\n'), ...(aviso && { systemMessage: aviso }) });
	sai(aviso && { systemMessage: aviso });
} catch (erro) {
	sai({ systemMessage: `alicerce stop: o registro desta sessão não foi conferido (${erro.message})` });
}
