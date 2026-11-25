# Acrescenta uma linha bem formada a um log de decisões (TSV).
# Uso: log.ps1 <logfile> <fase> <decisão> <porquê> <evidência> <resultado>
# Porte de um script de terceiros sob licença MIT. Ver ../LICENSE-MIT.

$ErrorActionPreference = 'Stop'

if ($args.Count -ne 6) {
	[Console]::Error.WriteLine('uso: log.ps1 <logfile> <fase> <decisão> <porquê> <evidência> <resultado>')
	exit 1
}

$logfile = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath([string]$args[0])
$logdir = Split-Path -Parent $logfile
if ($logdir -and -not (Test-Path -LiteralPath $logdir)) {
	New-Item -ItemType Directory -Force -Path $logdir | Out-Null
}

$utf8 = [System.Text.UTF8Encoding]::new($false)

# Sempre acrescenta, nunca trunca. Se o teste falhar para um log que existe,
# o custo é uma linha de cabeçalho a mais, não as linhas do log.
$vazio = -not (Test-Path -LiteralPath $logfile) -or (Get-Item -LiteralPath $logfile).Length -eq 0
if ($vazio) {
	[System.IO.File]::AppendAllText($logfile, "ts`tphase`tdecision`twhy`tevidence`tresult`n", $utf8)
}

# Tira tab, quebra de linha e CR para a célula ficar em uma linha. Prefixa com
# aspa simples a célula que uma planilha leria como fórmula (=, +, -, @):
# a evidência pode vir de texto gerado ou de terceiros.
function Limpar([string]$v) {
	$v = $v -replace "[`t`n`r]", ' '
	if ($v -match '^[=+\-@]') { return "'" + $v }
	return $v
}

$ts = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ', [System.Globalization.CultureInfo]::InvariantCulture)
$celulas = @($ts) + ($args[1..5] | ForEach-Object { Limpar ([string]$_) })
[System.IO.File]::AppendAllText($logfile, ($celulas -join "`t") + "`n", $utf8)
