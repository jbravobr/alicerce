// Hook Stop. Uma sessão que editou arquivos do projeto termina com pelo menos
// uma linha sua no log de decisões (decisions.tsv ou .audit/*.tsv), fora a
// linha start. Sem ela, bloqueia a parada uma vez e diz por quê. Na segunda
// tentativa (stop_hook_active), deixa parar e avisa o usuário.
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
	const inicio = Math.min(...entradas.map((e) => Date.parse(e.timestamp)).filter(Number.isFinite));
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
	if (editados.size === 0 || registrouDesde(raiz, inicio)) sai();

	const script = path.join(__dirname, '..', 'scripts', 'log.js');
	const log = path.join(raiz, 'decisions.tsv');
	const comando = `node ${script} ${log} <phase> <decision> <why> <evidence> <result>`;
	if (evento.stop_hook_active) {
		// O modelo não registrou: o hook deixa a trilha e uma pendência para a próxima sessão.
		const lista = [...editados].slice(0, 5).join(', ') + (editados.size > 5 ? ` e mais ${editados.size - 5}` : '');
		try {
			execFileSync(process.execPath, [script, log, 'registro-automático', 'sessão terminou sem registrar as próprias decisões', `editou ${lista}`, `sessão ${evento.session_id || 'desconhecida'}`, 'open'], { stdio: 'pipe', timeout: 20000 });
		} catch (erro) {
			sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões, e o hook não deu para gravar a linha open no ${log}: ${String(erro.stderr || erro.message).trim().split('\n')[0]}` });
		}
		sai({ systemMessage: `alicerce: a sessão editou ${raiz} sem registrar decisões. O hook gravou uma linha open no ${log}.` });
	}
	sai({
		decision: 'block',
		reason: `Esta sessão editou arquivos de ${raiz} e não gravou nenhuma linha no log de decisões. Registre as decisões e os checkpoints desta sessão antes de parar, com: ${comando}`,
	});
} catch (erro) {
	sai({ systemMessage: `alicerce stop: o registro desta sessão não foi conferido (${erro.message})` });
}
