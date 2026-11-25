// Hook PreToolUse. Duas travas:
// 1. Nega Edit e Write no log de decisões, que é só de acréscimo.
// 2. Pede confirmação antes de um force-push.
// Qualquer falha de leitura libera a chamada: a trava nunca derruba a sessão.

const fs = require('fs');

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

if (ferramenta === 'Edit' || ferramenta === 'Write') {
	const caminho = String(entrada.file_path || '').replace(/\\/g, '/');
	const ehLog = /(^|\/)decisions\.tsv$/i.test(caminho) || /(^|\/)\.audit\/[^/]+\.tsv$/i.test(caminho);
	if (ehLog) {
		decide('deny', 'O log de decisões é só de acréscimo. Use C:\\Users\\jbrav\\.claude\\alicerce\\scripts\\log.ps1. Uma decisão errada recebe uma linha nova que a substitui.');
	}
}

if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
	const comando = String(entrada.command || '');
	const forcePush = /\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(--force(-with-lease|-if-includes)?(=\S+)?|-[A-Za-z]*f[A-Za-z]*|\+[\w./-]+)(\s|$)/;
	if (forcePush.test(comando)) {
		decide('ask', 'Force-push não se desfaz em branch compartilhada. Confirme antes de seguir.');
	}
}

process.exit(0);
