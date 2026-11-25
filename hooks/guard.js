// Hook PreToolUse. Duas travas:
// 1. Nega Edit e Write no log de decisões, que é só de acréscimo.
// 2. Pede confirmação antes de um force-push.
// Qualquer falha de leitura libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');
const path = require('path');

function decide(decisao, motivo) {
	process.stdout.write(JSON.stringify({
		hookSpecificOutput: {
			hookEventName: 'PreToolUse',
			permissionDecision: decisao,
			permissionDecisionReason: motivo,
		},
	}));
	process.exit(0);
}

let evento;
try {
	evento = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch {
	process.exit(0);
}

const ferramenta = evento.tool_name;
const entrada = evento.tool_input || {};

const SO_ACRESCIMO = `O log de decisões é só de acréscimo. Use ${path.join(__dirname, '..', 'scripts', 'log.ps1')}. Uma decisão errada recebe uma linha nova que a substitui.`;

// Um caminho de log: decisions.tsv ou .audit/<algo>.tsv, com barra de qualquer tipo.
const NOME = String.raw`(?:decisions\.tsv|\.audit[\\/][^\\/\s"';|&]+\.tsv)(?=$|[\s"';|&)])`;
const TEM_LOG = new RegExp(String.raw`(?:^|[\\/\s"'=>])` + NOME, 'i');
// O alvo do redirecionamento é um caminho contínuo que termina no log.
const REDIRECIONA = new RegExp(String.raw`>{1,2}\s*["']?(?:[^\s"';|&]*[\\/])?` + NOME, 'i');
// Comandos que alteram ou apagam o arquivo em qualquer posição.
const ALTERA = /^(?:sudo\s+)?(?:tee|Tee-Object|sed\s+(?:-[a-zA-Z]*\s+)*-i|perl\s+-[a-zA-Z]*i|truncate|rm|del|erase|Remove-Item|ri|mv|move|Move-Item|Rename-Item|Add-Content|ac|Set-Content|sc|Out-File|Clear-Content|clc|New-Item|ni|git\s+(?:checkout|restore|rm|mv|reset))\b/i;
// Comandos que só escrevem no último argumento.
const COPIA = /^(?:cp|copy|Copy-Item|cpi)\b/i;
const SCRIPT_DO_LOG = /[\\/]scripts[\\/]log\.(?:ps1|js)\b/i;

function escreveNoLog(comando) {
	return comando
		.split(/\|\||&&|[;|\n]/)
		.map((s) => s.trim())
		.filter((s) => s && TEM_LOG.test(s) && !SCRIPT_DO_LOG.test(s))
		.some((s) => {
			if (REDIRECIONA.test(s) || ALTERA.test(s)) return true;
			if (COPIA.test(s)) return TEM_LOG.test(s.split(/\s+/).pop());
			return false;
		});
}

if (ferramenta === 'Edit' || ferramenta === 'Write') {
	const caminho = String(entrada.file_path || '').replace(/\\/g, '/');
	const ehLog = /(^|\/)decisions\.tsv$/i.test(caminho) || /(^|\/)\.audit\/[^/]+\.tsv$/i.test(caminho);
	if (ehLog) decide('deny', SO_ACRESCIMO);
}

if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
	const comando = String(entrada.command || '');
	if (escreveNoLog(comando)) decide('deny', SO_ACRESCIMO);
	const forcePush = /\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(--force(-with-lease|-if-includes)?(=\S+)?|-[A-Za-z]*f[A-Za-z]*|\+[\w./-]+)(\s|$)/;
	if (forcePush.test(comando)) {
		decide('ask', 'Force-push não se desfaz em branch compartilhada. Confirme antes de seguir.');
	}
}

process.exit(0);
