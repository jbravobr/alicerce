// Hook Stop. Uma sessão que editou arquivos do projeto termina com pelo menos
// uma linha sua no log de decisões (decisions.tsv ou .audit/*.tsv), fora a
// linha start. Sem ela, bloqueia a parada uma vez e diz por quê. Na segunda
// tentativa (stop_hook_active), deixa parar e avisa o usuário.
// Qualquer falha de leitura libera a parada: o hook nunca prende a sessão.

const fs = require('fs');
const path = require('path');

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

function logs(raiz) {
	const lista = [path.join(raiz, 'decisions.tsv')];
	const audit = path.join(raiz, '.audit');
	if (fs.existsSync(audit)) {
		for (const f of fs.readdirSync(audit)) if (f.endsWith('.tsv')) lista.push(path.join(audit, f));
	}
	return lista.filter((f) => fs.existsSync(f));
}

function registrouDesde(raiz, inicio) {
	return logs(raiz).some((f) =>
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
} catch {
	sai();
}

try {
	const raiz = evento.cwd || process.cwd();
	if (!evento.transcript_path || !fs.existsSync(evento.transcript_path)) sai();
	const entradas = linhasJson(evento.transcript_path);
	const inicio = Math.min(...entradas.map((e) => Date.parse(e.timestamp)).filter(Number.isFinite));
	if (!Number.isFinite(inicio)) sai();

	const editou = entradas.some((e) =>
		(e.message?.content || []).some?.((b) => b.type === 'tool_use' && ['Edit', 'Write', 'NotebookEdit'].includes(b.name) && dentroDe(raiz, String(b.input?.file_path || b.input?.notebook_path || ''))),
	);
	if (!editou || registrouDesde(raiz, inicio)) sai();

	const comando = `pwsh -NoProfile -File ${path.join(__dirname, '..', 'scripts', 'log.ps1')} ${path.join(raiz, 'decisions.tsv')} <phase> <decision> <why> <evidence> <result>`;
	if (evento.stop_hook_active) {
		sai({ systemMessage: `alicerce: esta sessão editou ${raiz} e terminou sem nenhuma linha no log de decisões.` });
	}
	sai({
		decision: 'block',
		reason: `Esta sessão editou arquivos de ${raiz} e não gravou nenhuma linha no log de decisões. Registre as decisões e os checkpoints desta sessão antes de parar, com: ${comando}`,
	});
} catch {
	sai();
}
