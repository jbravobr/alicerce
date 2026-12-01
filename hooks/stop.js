// Hook Stop. Uma sessão que editou arquivos do projeto termina com pelo menos
// uma linha sua no log de decisões (decisions.tsv ou .audit/*.tsv), fora a
// linha start. Sem ela, bloqueia a parada uma vez e diz por quê. Na segunda
// tentativa (stop_hook_active), deixa parar e avisa o usuário.
// Bloqueia uma vez também quando a sessão deixou linha open sem fechamento.
// Qualquer falha de leitura libera a parada: o hook nunca prende a sessão.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { raizDoProjeto, logsDe } = require('./logs');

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

// Pendência sem fechamento: linha open desta sessão, fora a start, que nenhuma
// linha posterior de nenhum log cita pelo ts completo. A linha start cita uma
// faixa de ts e não fecha nada.
function pendencias(raiz, inicio) {
	const linhas = logsDe(raiz).flatMap((f) =>
		fs
			.readFileSync(f, 'utf8')
			.split('\n')
			.slice(1)
			.map((l) => l.split('\t'))
			.filter((c) => c.length >= 6),
	);
	const fecha = (d, c) => d !== c && d[1] !== 'start' && Date.parse(d[0]) >= Date.parse(c[0]) && d.slice(1, 6).join('\t').includes(c[0]);
	return linhas.filter((c) => c[5].trim().toLowerCase() === 'open' && c[1] !== 'start' && Date.parse(c[0]) >= inicio && !linhas.some((d) => fecha(d, c)));
}

function registrouDesde(raiz, inicio) {
	return logsDe(raiz).some((f) =>
		fs
			.readFileSync(f, 'utf8')
			.split('\n')
			.slice(1)
			.map((l) => l.split('\t'))
			.some((c) => c.length >= 6 && c[1] !== 'start' && Date.parse(c[0]) >= inicio),
	);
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
			execFileSync(process.execPath, [script, log, 'registro-automático', 'sessão terminou sem registrar as próprias decisões', `editou ${lista}`, `sessão ${evento.session_id || 'desconhecida'}`, 'open'], { stdio: 'pipe', timeout: 20000 });
		} catch (erro) {
			sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões, e o hook não deu para gravar a linha open no ${log}: ${String(erro.stderr || erro.message).trim().split('\n')[0]}` });
		}
		sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões. O hook gravou uma linha open no ${log}.` });
	}
	const motivos = [];
	if (semRegistro) motivos.push(`Esta sessão editou arquivos de ${raiz} e não gravou nenhuma linha no log de decisões. Registre as decisões e os checkpoints desta sessão antes de parar, com: ${comando}`);
	const abertas = pendencias(raiz, inicio);
	if (abertas.length) {
		const lista = abertas.slice(0, 10).map((c) => `- ${c[0]}: ${c[2].slice(0, 60)}`).join('\n') + (abertas.length > 10 ? `\ne mais ${abertas.length - 10}` : '');
		motivos.push(`Esta sessão deixou ${abertas.length} pendência(s) sem fechamento no log de decisões:\n${lista}\nFeche cada uma com uma linha nova que cite o ts completo dela na coluna evidence. Uma pendência adiada de verdade também recebe uma linha, que cita o ts e diz para quando foi adiada. Grave com: ${comando}`);
	}
	if (motivos.length) sai({ decision: 'block', reason: motivos.join('\n\n') });
	sai();
} catch (erro) {
	sai({ systemMessage: `alicerce stop: o registro desta sessão não foi conferido (${erro.message})` });
}
