const { spawnSync } = require('child_process');
const { arvoreDeTrabalho } = require('../hooks/conteudo.js');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTAO = path.join(__dirname, '..', 'hooks', 'portao.js');
const { analisa, decide, evento, publica, tem } = require(PORTAO);
let falhas = 0;
function espera(nome, obtido, esperado) {
	const ok = obtido === esperado;
	if (!ok) falhas++;
	console.log(`${ok ? 'ok  ' : 'FALHA'} ${nome}: ${obtido}${ok ? '' : ` (esperado ${esperado})`}`);
}
function tenta(f) {
	try {
		return f();
	} catch (erro) {
		return `lançou ${erro.message}`;
	}
}

const resumo = (a) => [publica(a) && 'publica', tem(a, ['commit']) && 'commit', a.todos && 'todos', a.nomeiaCodigo && 'código', ...[...a.pastas].filter((p) => p !== '.').map((p) => `pasta=${p}`), ...a.mensagens.map((m) => `msg=${m}`)].filter(Boolean).join(' ') || 'nada';
for (const [comando, esperado, dialeto] of [
	['git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['git -C pasta commit -m "feat: x"', 'publica commit pasta=pasta msg=feat: x'],
	['git add . && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add -A; git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add -u && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git add decisions.tsv .audit/t.tsv && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add src/a.js && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git commit -m "feat: x" -- src/a.js', 'publica commit código msg=feat: x'],
	['git commit -qa -m "chore: trilha"', 'publica commit todos msg=chore: trilha'],
	['git commit -am "feat: y"', 'publica commit todos msg=feat: y'],
	['git commit --all --message="feat: z"', 'publica commit todos msg=feat: z'],
	['git commit -m "\nfeat: linha em branco antes\n\ncorpo"', 'publica commit msg=feat: linha em branco antes'],
	['git commit -F msg.txt', 'publica commit'],
	['git commit', 'publica commit'],
	["git commit -m \"$(cat <<'EOF'\nfeat: x\n\nCo-Authored-By: y\nEOF\n)\"", 'publica commit msg=feat: x'],
	["git commit -m \"$(cat <<EOF\nfeat: $X\nEOF\n)\"", 'publica commit msg=feat: $X'],
	["git commit -m 'feat(`a`): aceita $X'", 'publica commit msg=feat(`a`): aceita $X'],
	['git commit -m "$TIPO: x"', 'publica commit'],
	['git commit -qa -m "chore: trilha`n`ncorpo"; git log --oneline -1', 'publica commit todos msg=chore: trilha`n`ncorpo'],
	['echo $(date) && git push', 'publica'],
	['git push origin main', 'publica'],
	['git -C ../wt push', `publica pasta=${path.join('..', 'wt')}`],
	['cd ../wt && gh pr create --fill', `publica pasta=${path.join('..', 'wt')}`],
	['git push; cd ../wt && git merge x', `publica pasta=${path.join('..', 'wt')}`],
	['git merge feat/x', 'publica'],
	['git cherry-pick abc', 'publica'],
	['git revert abc', 'publica'],
	['git am patch.mbox', 'publica'],
	['gh pr create --fill', 'publica'],
	['gh pr merge 12 --squash', 'publica'],
	['& "C:\\Program Files\\Git\\bin\\git.exe" commit -m "feat: x"', 'publica commit msg=feat: x'],
	['git status', 'nada'],
	['git log -- decisions.tsv', 'nada'],
	['git commit --dry-run -a', 'nada'],
	['git merge --abort', 'nada'],
	['git cherry-pick --continue', 'nada'],
	['git rebase --quit', 'nada'],
	['git push --dry-run', 'nada'],
	['git push -n origin main', 'nada'],
	['gh pr view 12', 'nada'],
	['echo $(git status)', 'nada'],
	['git commit -m "--dry-run"', 'publica commit msg=--dry-run'],
	['git commit -m --abort', 'publica commit msg=--abort'],
	['git commit -F --dry-run', 'publica commit'],
	['git commit --mess --dry-run', 'publica commit msg=--dry-run'],
	['git commit -am --dry-run', 'publica commit todos msg=--dry-run'],
	['git merge -m "--abort" feat/x', 'publica'],
	['git cherry-pick -m 1 --continue', 'nada'],
	['git cherry-pick -X --continue abc', 'publica'],
	['git push -o --dry-run origin main', 'publica'],
	['git push --repo -n', 'publica'],
	['git push origin -- --dry-run', 'publica'],
	['git push -nu origin main', 'nada'],
	['env git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['env -i -u HOME PATH=/usr/bin git push', 'publica'],
	['env -S "git commit -m \'feat: x\'"', 'publica commit todos'],
	['VAR=1 OUTRA=2 git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['command git push', 'publica'],
	['sudo -u root git push', 'publica'],
	['nohup git push origin main &', 'publica'],
	['time git push', 'publica'],
	['echo x | xargs git commit -m "feat: x"', 'publica commit todos'],
	['ls | xargs -I {} git add {}; git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['bash -c "git commit -m \'feat: x\'"', 'publica commit msg=feat: x'],
	['sh -c \'git add . && git commit -m "feat: x"\'', 'publica commit código msg=feat: x'],
	['bash -lc "git push"', 'publica'],
	['bash -o pipefail -c "git push"', 'publica'],
	['pwsh -c "git push"', 'publica'],
	['pwsh -NoProfile -ExecutionPolicy Bypass -Command "git push origin main"', 'publica'],
	['powershell -command git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['powershell "git push"', 'publica'],
	[`pwsh -EncodedCommand ${Buffer.from('git push origin main', 'utf16le').toString('base64')}`, 'publica'],
	['cmd /c git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['cmd.exe /d /C "git push"', 'publica'],
	['& git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['C:/Git/bin/git.exe push', 'publica'],
	['cmd /c cmd /c cmd /c cmd /c cmd /c cmd /c git push', 'publica'],
	['timeout 10 git push', 'publica'],
	['node -e "require(\'child_process\').execSync(\'git push\')"', 'publica'],
	['find . -name x -exec git commit -m x ;', 'publica commit todos'],
	['Start-Process git -ArgumentList "commit","-m","x"', 'publica commit todos'],
	['git log --grep commit', 'nada'],
	['git log --grep "push" --oneline', 'nada'],
	['cd x && git log --grep commit', 'nada'],
	['grep -rn "git commit" docs', 'nada'],
	['Select-String -Path README.md -Pattern "git push"', 'nada'],
	[`node ${path.join(__dirname, '..', 'scripts', 'log.js').replace(/\\/g, '/')} decisions.tsv F1 "git commit -a só depois do painel" w e r`, 'nada'],
	[`node ${path.join(__dirname, '..', 'scripts', 'log.js')} decisions.tsv F1 "git commit -a só depois do painel" w e r`, 'nada', 'powershell'],
	[`node "${path.join(__dirname, '..', 'scripts', 'log.js').replace(/\\/g, '/')}" s1 principal nao-fez "git commit" "o usuário pediu sem commit"`, 'nada'],
	[`node "${path.join(__dirname, '..', 'scripts', 'log.js').replace(/\\/g, '/')}" s1 a1 nao-fez "git push e gh pr create" "ficam com o principal"`, 'nada'],
	[`node "${path.join(__dirname, '..', 'scripts', 'log.js')}" s1 principal pulou "git commit do decisions.tsv" "depois"`, 'nada', 'powershell'],
	['bash deploy.sh', 'nada'],
	['git add decisions.tsv && git commit -m "chore: trilha" 2>&1', 'publica commit msg=chore: trilha'],
	['git commit -m "chore: trilha" 2>/dev/null', 'publica commit msg=chore: trilha'],
	['git log --oneline $(git merge-base HEAD main)..HEAD', 'nada'],
	['git push origin $(git branch --show-current)', 'publica'],
	['echo "git commit"', 'nada'],
	// P1: só o primeiro -m é o assunto; here-string do PowerShell; palavra vazia entre aspas.
	['git commit -a -m "feat: x" -m "corpo"', 'publica commit todos msg=feat: x'],
	['git commit --message "feat: x" --message "corpo"', 'publica commit msg=feat: x'],
	['git commit -m "feat: x" -m "" -m "Co-Authored-By: X <x@y>"', 'publica commit msg=feat: x'],
	["git commit -a -m @'\nfeat: x\n\nObjetivo: y\n'@", 'publica commit todos msg=feat: x'],
	['git commit -m @"\r\nfeat: x\r\n\r\ncorpo\r\n"@', 'publica commit msg=feat: x'],
	['git commit -m "$MSG"', 'publica commit'],
	// P2: comentário e aspa aberta.
	['git status # what\'s staged\ngit commit -m "feat: x"', 'publica commit msg=feat: x'],
	["# don't forget the log\ngit add a.js\ngit commit -m \"feat: x\"", 'publica commit código msg=feat: x'],
	['git log --format=%h#x', 'nada'],
	['git commit -m "feat: x', 'publica commit todos'],
	['echo "it\'s', 'nada'],
	// P3: redirecionamento de entrada e heredoc são dado.
	["git add decisions.tsv && git commit -F - <<'EOF'\nchore: trilha\n\nObjetivo: x\nEOF", 'publica commit msg=chore: trilha'],
	['git commit -m "chore: trilha" < /dev/null', 'publica commit msg=chore: trilha'],
	["cat > notas.md <<'EOF'\nDepois rode git commit e git push.\nEOF", 'nada'],
	['cat <<-EOF\n\tgit push\n\tEOF\ngit status', 'nada'],
	["git commit -m \"$(cat <<'EOF'\nfix: it's fine\nEOF\n)\"", "publica commit msg=fix: it's fine"],
	['git commit -F - <<< "chore: trilha"', 'publica commit msg=chore: trilha'],
	["bash <<'EOF'\ngit push\nEOF", 'publica'],
	['bash <<< "git push"', 'publica'],
	["python - <<'EOF'\nimport subprocess; subprocess.run(['git', 'push'])\nEOF", 'publica'],
	// P4: o texto bruto decide só com executor conhecido; substituição é lida de novo.
	['rg -n "git push" docs', 'nada'],
	['echo "x $(git log -1)"', 'nada'],
	['chmod +x .git/hooks/pre-commit', 'nada'],
	['git status && echo "Last commit: $(git log -1 --oneline)"', 'nada'],
	['sed -n "/git push/p" README.md', 'nada'],
	['npx commitlint --from HEAD~1', 'nada'],
	['node tests/portao.test.js | findstr "git commit"', 'nada'],
	['diff <(git show HEAD:a.js) a.js', 'nada'],
	['timeout 60 git commit -m "arruma"', 'publica commit todos'],
	['echo $(git push)', 'publica'],
	['echo `git push`', 'publica'],
	['Write-Output (git push)', 'publica'],
	['$r = git push origin main', 'publica'],
	['eval "git push"', 'publica'],
	['git add a.js; if ($?) { git commit -m "feat: x" }', 'publica commit código msg=feat: x'],
	['if git diff --quiet; then echo ok; else git commit -am "fix: x"; fi', 'publica commit todos msg=fix: x'],
	// P5: segmento anterior que escreve, rm, mv, stage e add sem pathspec contam como código.
	['sed -i s/1/2/ a.js && git commit -am "fix: x"', 'publica commit todos código msg=fix: x'],
	['Set-Content a.js 2; git commit -am "fix: x"', 'publica commit todos código msg=fix: x'],
	['echo x > a.js && git commit -am "fix: x"', 'publica commit todos código msg=fix: x'],
	['node tests/run.js && git commit -m "chore: trilha"', 'publica commit código msg=chore: trilha'],
	['git rm b.js && git commit -m "chore: remove b"', 'publica commit código msg=chore: remove b'],
	['git mv a.js b.js; git commit -m "refactor: renomeia"', 'publica commit código msg=refactor: renomeia'],
	['git stage -A && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git ls-files -m | xargs git add && git commit -m "feat: x"', 'publica commit código msg=feat: x'],
	['git status && git diff --stat && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['echo ok > /dev/null && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git commit -m "chore: trilha" && sed -i s/a/b/ x', 'publica commit msg=chore: trilha'],
	// P6: cd, pushd e Set-Location definem a pasta do git, combinada com -C.
	['cd ../wt && git commit -am "feat: x"', `publica commit todos pasta=${path.join('..', 'wt')} msg=feat: x`],
	['pushd ../x; git commit -m "feat: x"', `publica commit pasta=${path.join('..', 'x')} msg=feat: x`],
	['Set-Location -Path ../x; git commit -m "feat: x"', `publica commit pasta=${path.join('..', 'x')} msg=feat: x`],
	['cd a && git -C b commit -m "feat: x"', `publica commit pasta=${path.join('a', 'b')} msg=feat: x`],
	['pushd a; popd; git commit -m "feat: x"', 'publica commit msg=feat: x'],
	...(process.platform === 'win32' ? [
		['git -C /c/x commit -m "feat: x"', 'publica commit pasta=C:\\x msg=feat: x'],
		['cd /c/x && git commit -m "feat: x"', 'publica commit pasta=C:\\x msg=feat: x'],
	] : []),
	// P7: .audit como pathspec é log.
	['git add .audit/ && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add .audit && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add ./decisions.tsv && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add .audit/tarefa-resume.md decisions.tsv && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	['git add .audit/fechamento.jsonl decisions.tsv && git commit -m "chore: trilha"', 'publica commit msg=chore: trilha'],
	// P8: opções do gh antes e depois de pr; a CLI do Origin.
	['gh pr -R o/r create --fill', 'publica'],
	['gh -R o/r pr merge 12', 'publica'],
	['gh --repo=o/r pr create', 'publica'],
	['origin pr create --status open', 'publica'],
	['gh -R o/r pr view 12', 'nada'],
	['origin pr view 3', 'nada'],
	// R1: nomes do Object.prototype não derrubam o parser.
	['git constructor -x', 'nada'],
	['git __proto__', 'nada'],
	['constructor git push', 'publica'],
	['__proto__ git push', 'publica'],
	['hasOwnProperty -c "git push"', 'publica'],
	// Programa desconhecido e leitor que executa comando: o texto bruto decide.
	[`awk 'BEGIN{system("git push")}'`, 'publica'],
	['awk "/git push/" README.md', 'nada'],
	['awk -f prog.awk "git push"', 'publica'],
	['sed -n 1e\\ git\\ push x', 'publica'],
	['sed "s/x/git push/w out" f', 'publica'],
	['sed -i "s/git push/x/" f', 'nada'],
	['rg --pre ./x "git push"', 'publica'],
	['sort --compress-program "git push" f', 'publica'],
	['jq ".git.push" x', 'nada'],
	['xargs -a f git push', 'publica'],
	['ssh h git push', 'publica'],
	['parallel git push ::: a b', 'publica'],
	['npx foo "git push"', 'publica'],
	['xargs git -C x push', 'publica'],
	['xargs gh pr create', 'publica'],
	['git.cmd push', 'publica'],
	['parallel git ::: push', 'publica'],
	['xargs git --config-env a=B push', 'publica'],
	['Start-Process git -ArgumentList "-C x push"', 'publica', 'powershell'],
	['Start-Process gh -ArgumentList "pr create"', 'publica', 'powershell'],
	['parallel gh pr {} ::: create', 'publica'],
	['claude -p --allowedTools "Bash(git:*)" "Faça o commit quando terminar."', 'nada'],
	['foo --tool=gitlab "push the button"', 'nada'],
	['claude -p --allowedTools="Bash(npm:*),Bash(git:*),Read" "Faça o commit."', 'nada'],
	['claude -p --allowedTools "Bash(git:*)" <<< "faça o commit"', 'nada'],
	['claude -p --disallowedTools "Bash(git push:*)" "rode os testes"', 'nada'],
	['claude -p --model sonnet --allowedTools "Bash(git:*)" "Faça o commit."', 'nada'],
	['claude -p -- "--allowedTools=Bash(git push)"', 'publica'],
	['claude -p --append-system-prompt --allowedTools "Bash(git push)"', 'publica'],
	['claude -p --system-prompt "--allowedTools=Bash(git push)" y', 'publica'],
	['claude -p --model --allowedTools "Bash(git push)"', 'publica'],
	['claude -p {--,} --allowedTools "rode git push"', 'publica'],
	['X=--append-system-prompt; claude -p $X --allowedTools "rode git push"', 'publica'],
	['claude -p --allowedTools "rode git push origin master"', 'publica'],
	['claude -p --bare --allowedTools "Bash(git:*)" "Faça o commit."', 'nada'],
	['claude -p --allowedTools "Bash(git:*) Read mcp__srv__tool" "Faça o commit."', 'nada'],
	["perl -e \"system('git push')\"", 'publica'],
	["ruby -e \"system('git', 'push')\"", 'publica'],
	["perl -e 'system(\"gh pr create\")'", 'publica'],
	["claude -p --allowedTools \"Bash(x'\\$(git push)')\" y", 'publica'],
	['foo "Bash(git:*)" "faça o commit"', 'publica commit todos'],
	['claude -p "Bash(git:*)" "faça o commit"', 'publica commit todos'],
	['xargs git <<< push', 'publica'],
	['xargs gh pr <<< create', 'publica'],
	['xargs {git,} push', 'publica'],
	['nohup {git,} push', 'publica'],
	['foo "x(git" "push)"', 'publica'],
	['$(which git) push', 'publica'],
	['$(which gh) pr create', 'publica'],
	['`which git` push', 'publica'],
	['foo --cmd=git push', 'publica'],
	['Start-Process -FilePath:git -ArgumentList push', 'publica', 'powershell'],
	// Escapes do bash: \ fora de aspas e em aspas duplas, $'...' e continuação de linha.
	['git commit -m feat\\:\\ x', 'publica commit msg=feat: x'],
	["echo it\\'s; git commit -m \"feat: x\"", 'publica commit msg=feat: x'],
	['git status \\\n&& git commit -m "feat: x"', 'publica commit msg=feat: x'],
	['git commit -m "feat: \\"x\\""', 'publica commit msg=feat: "x"'],
	['git commit -m "feat: x \\y"', 'publica commit msg=feat: x \\y'],
	["git commit -m $'feat: x\\nbody'", 'publica commit msg=feat: x'],
	["$'\\x67it' push", 'publica'],
	['git push \\', 'publica'],
	// No PowerShell, a crase é o escape, e a barra é literal.
	['git com`mit -m "feat: x"', 'publica commit msg=feat: x', 'powershell'],
	['git commit -qa -m "chore: trilha`n`ncorpo"', 'publica commit todos msg=chore: trilha', 'powershell'],
	['cd C:\\x && git commit -m "feat: x"', 'publica commit pasta=C:\\x msg=feat: x', 'powershell'],
	['git push `', 'publica', 'powershell'],
]) espera(`analisa(${JSON.stringify(comando)})${dialeto ? ` no ${dialeto}` : ''}`, tenta(() => resumo(analisa(comando, dialeto))), esperado);

const T = (min) => Date.parse('2026-03-01T10:00:00Z') + min * 60000;
const mudanca = (min, arquivo = 'src/a.js') => evento.mudanca(T(min), arquivo, 'principal');
const risco = (min) => mudanca(min, 'hooks/a.js');
const publicacao = (min) => evento.publicacao(T(min), 'git commit -m "feat: x"');
const commitDeSubagente = (min) => evento.commitDeSubagente(T(min), 'git commit -m "feat: b"', 'subagente');
const verde = (min) => evento.teste(T(min), true);
const vermelho = (min) => evento.teste(T(min), false);
const agente = (min, { model = 'opus', prompt = 'Papel: revisao\nleia o diff', agente = 'general-purpose', concluido = T(min + 0.5), effort } = {}) => evento.revisao(T(min), { id: `a${min}`, agente, prompt, model, effort, concluido });
const CORRIGE = 'Papel: correcao\nx';
const COMMIT = analisa('git commit -m "feat: x"');
const PUSH = analisa('git push');
const FIX = analisa('git commit -m "fix: x"');
const SEM_FATOS = { indice: [], arvore: [], prova: { teste: 'npm test', risco: ['hooks'], revisao: true } };
const avaliou = (min, tipo, valida = true) => evento.avaliacao(T(min), tipo, valida);
const AVALIADO = [avaliou(1000, 'propriedade'), avaliou(1000, 'mutacao')];
const focado = (min, passou, comando = 'npx vitest run a.test.js', raiz) => evento.focado(T(min), passou, raiz, comando);
const fatosCom = (mais) => ({ ...SEM_FATOS, ...mais });
const veredito = (r) => (r.libera ? 'libera' : `nega: ${r.falta.join(', ')}`);
const PAPEIS_DE_REVISAO = ['Papel: revisao', 'papel: Revisão.', 'Papel: revisão'.normalize('NFD'), '**Papel:** `revisao`', '\n\n  Papel : revisao  '];
const OUTROS_PAPEIS = ['Papel: revisao e correcao', 'Papel: revisao do diff', 'Papel:', 'Objetivo: x\nPapel: revisao', 'sem papel'];
const PAPEIS_DE_CORRECAO = ['Papel: correcao', 'Papel: correção'.normalize('NFD'), 'Papel: correcao do achado 1'];
for (const [nome, eventos, acao, fatos, esperado] of [
	...PAPEIS_DE_REVISAO.map((p) => [`leitura com ${JSON.stringify(p)}`, [risco(1), verde(2), agente(3, { prompt: `${p}\nleia` })], COMMIT, SEM_FATOS, 'libera']),
	...OUTROS_PAPEIS.map((p) => [`não é leitura: ${JSON.stringify(p)}`, [risco(1), verde(2), agente(3, { prompt: `${p}\nleia` })], COMMIT, SEM_FATOS, 'nega: leitura']),
	...PAPEIS_DE_CORRECAO.map((p) => [`correção delegada com ${JSON.stringify(p)}`, [mudanca(1), agente(2, { prompt: `${p}\ncorrija` }), verde(3)], COMMIT, SEM_FATOS, 'nega: vermelho']),
	['nada mudou, nada a provar', [], COMMIT, SEM_FATOS, 'libera'],
	['mudança sem teste', [mudanca(1)], COMMIT, SEM_FATOS, 'nega: verde'],
	['mudança com teste verde', [mudanca(1), verde(2)], COMMIT, SEM_FATOS, 'libera'],
	['mudança com teste vermelho', [mudanca(1), vermelho(2)], COMMIT, SEM_FATOS, 'nega: verde'],
	['teste verde antes da mudança', [verde(1), mudanca(2)], COMMIT, SEM_FATOS, 'nega: verde'],
	['teste lançado junto com a mudança', [mudanca(1), verde(1)], COMMIT, SEM_FATOS, 'nega: verde'],
	['vermelho depois do verde, sem mudança', [mudanca(1), verde(2), vermelho(3)], COMMIT, SEM_FATOS, 'nega: verde'],
	['verde, vermelho e verde, sem mudança', [mudanca(1), verde(2), vermelho(3), verde(4)], COMMIT, SEM_FATOS, 'libera'],
	['push logo depois do commit aceito', [mudanca(1), verde(2), publicacao(3)], PUSH, SEM_FATOS, 'libera'],
	['commits seguidos usam o mesmo teste', [mudanca(1), verde(2), publicacao(3), publicacao(4)], COMMIT, fatosCom({ indice: ['src/b.js'] }), 'libera'],
	['mudança depois do commit pede teste novo', [mudanca(1), verde(2), publicacao(3), mudanca(4)], COMMIT, SEM_FATOS, 'nega: verde'],
	['projeto sem comando de teste', [mudanca(1), verde(2)], COMMIT, fatosCom({ prova: { problema: 'ausente' } }), 'nega: ausente'],
	['projeto sem comando de teste, commit só de log', [], COMMIT, fatosCom({ indice: ['decisions.tsv'], prova: { problema: 'ausente' } }), 'libera'],
	['projeto com comando inválido e mensagem ruim', [mudanca(1)], analisa('git commit -m "arruma"'), fatosCom({ prova: { problema: 'comando' } }), 'nega: comando, mensagem'],
	['índice com código', [], COMMIT, fatosCom({ indice: ['src/a.js'] }), 'nega: verde'],
	['índice só com logs', [], COMMIT, fatosCom({ indice: ['decisions.tsv', '.audit/t.tsv'], arvore: ['src/a.js'] }), 'libera'],
	['índice com o fechamento do turno', [], COMMIT, fatosCom({ indice: ['decisions.tsv', '.audit/fechamento.jsonl'], arvore: ['src/a.js'] }), 'libera'],
	['-a com código na árvore', [], analisa('git commit -a -m "chore: x"'), fatosCom({ arvore: ['src/a.js'] }), 'nega: verde'],
	['-a só com log na árvore', [], analisa('git commit -a -m "chore: x"'), fatosCom({ arvore: ['decisions.tsv'] }), 'libera'],
	['git add . no mesmo comando', [], analisa('git add . && git commit -m "chore: x"'), SEM_FATOS, 'nega: verde'],
	['push não olha o índice', [], PUSH, fatosCom({ indice: ['src/a.js'] }), 'libera'],
	['mensagem fora do formato com teste verde', [mudanca(1), verde(2)], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	['mensagem fora do formato sem mudança', [], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	// Correção: vermelho, depois verde.
	['fix com vermelho e verde', [mudanca(1), vermelho(2), mudanca(3), verde(4)], FIX, SEM_FATOS, 'libera'],
	['fix sem vermelho', [mudanca(1), verde(2)], FIX, SEM_FATOS, 'nega: vermelho'],
	['fix sem teste nenhum', [mudanca(1)], FIX, SEM_FATOS, 'nega: verde, vermelho'],
	['fix com vermelho e sem verde', [vermelho(1), mudanca(2)], FIX, SEM_FATOS, 'nega: verde'],
	['fix desfeito e refeito para mostrar o vermelho', [mudanca(1), verde(2), mudanca(3), vermelho(4), mudanca(5), verde(6)], FIX, SEM_FATOS, 'libera'],
	['fix: só no meio do assunto', [mudanca(1), verde(2)], analisa('git commit -m "test: fix: x"'), SEM_FATOS, 'libera'],
	['vermelho anterior a uma mudança já publicada', [vermelho(1), mudanca(2), verde(3), publicacao(4), mudanca(5), verde(6)], FIX, SEM_FATOS, 'nega: vermelho'],
	['vermelho antes de um commit só de log', [mudanca(1), verde(2), publicacao(3), vermelho(4), publicacao(5), mudanca(6), verde(7)], FIX, SEM_FATOS, 'libera'],
	['commit do repro e commit da correção com a mesma prova', [mudanca(1), vermelho(2), mudanca(3), verde(4), publicacao(5)], FIX, fatosCom({ indice: ['src/a.js'] }), 'libera'],
	['correção delegada sem vermelho', [mudanca(1), agente(2, { prompt: CORRIGE, model: 'sonnet' }), verde(3)], COMMIT, SEM_FATOS, 'nega: vermelho'],
	['correção delegada com vermelho e verde', [vermelho(1), agente(2, { prompt: CORRIGE, model: 'sonnet' }), mudanca(2.2), verde(3)], COMMIT, SEM_FATOS, 'libera'],
	['correção delegada que não concluiu', [mudanca(1), agente(2, { prompt: CORRIGE, concluido: null }), verde(3)], COMMIT, SEM_FATOS, 'libera'],
	// Risco: uma leitura por janela.
	['risco sem leitura', [risco(1), verde(2)], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco sem leitura, em projeto que não pede revisão', [risco(1), verde(2)], COMMIT, fatosCom({ prova: { teste: 'npm test', risco: ['hooks'], revisao: false } }), 'libera'],
	['risco sem teste, em projeto que não pede revisão', [risco(1)], COMMIT, fatosCom({ prova: { teste: 'npm test', risco: ['hooks'], revisao: false } }), 'nega: verde'],
	['risco com leitura', [risco(1), verde(2), agente(3)], COMMIT, SEM_FATOS, 'libera'],
	['risco com leitura em fable', [risco(1), verde(2), agente(3, { model: 'Fable' })], COMMIT, SEM_FATOS, 'libera'],
	['risco com leitura em sonnet', [risco(1), verde(2), agente(3, { model: 'sonnet' })], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco com agente de outro papel', [risco(1), verde(2), agente(3, { prompt: 'Papel: verificacao\nx' })], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco em que o sicko não vale como leitura', [risco(1), verde(2), agente(3, { agente: 'alicerce:comment-sicko' })], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco com leitura não concluída', [risco(1), verde(2), agente(3, { concluido: null })], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco com leitura anterior à mudança', [mudanca(1), agente(2), risco(3), verde(4)], COMMIT, SEM_FATOS, 'nega: leitura'],
	['correção depois da leitura não pede outra', [risco(1), agente(2), vermelho(3), risco(4), verde(5), risco(6), verde(7)], FIX, SEM_FATOS, 'libera'],
	['publicação aceita e risco de novo pede leitura', [risco(1), agente(2), verde(3), publicacao(4), risco(5), verde(6)], COMMIT, SEM_FATOS, 'nega: leitura'],
	['risco só no índice', [mudanca(1), verde(2)], COMMIT, fatosCom({ indice: ['hooks/a.js'] }), 'nega: leitura'],
	['risco só na árvore, com -a', [mudanca(1), verde(2)], analisa('git commit -am "feat: x"'), fatosCom({ arvore: ['hooks/a.js'] }), 'nega: leitura'],
	['risco só na árvore, sem -a', [mudanca(1), verde(2)], COMMIT, fatosCom({ arvore: ['hooks/a.js'] }), 'libera'],
	['risco só no índice, com leitura', [mudanca(1), agente(2), verde(3)], COMMIT, fatosCom({ indice: ['hooks/a.js'] }), 'libera'],
	['índice ilegível, com risco declarado', [mudanca(1), verde(2)], COMMIT, fatosCom({ indice: null }), 'nega: leitura'],
	['índice ilegível, sem risco declarado', [mudanca(1), verde(2)], COMMIT, fatosCom({ indice: null, prova: { teste: 'npm test', risco: [] } }), 'libera'],
	// Push, merge e PR pedem a prova só com commit de subagente na janela.
	['push com Edit sem commit', [mudanca(1)], PUSH, SEM_FATOS, 'libera'],
	['push com commit de subagente', [verde(1), commitDeSubagente(2)], PUSH, SEM_FATOS, 'nega: verde'],
	['push com commit de subagente e teste depois', [commitDeSubagente(1), verde(2)], PUSH, SEM_FATOS, 'libera'],
	['merge com commit de subagente', [commitDeSubagente(1)], analisa('git merge feat/x'), SEM_FATOS, 'nega: verde'],
	['gh pr create com commit de subagente', [commitDeSubagente(1)], analisa('gh pr create --fill'), SEM_FATOS, 'nega: verde'],
	['origin pr create com commit de subagente', [commitDeSubagente(1)], analisa('origin pr create --status open'), SEM_FATOS, 'nega: verde'],
	['cherry-pick com mudança na janela', [mudanca(1)], analisa('git cherry-pick abc'), SEM_FATOS, 'nega: verde'],
	['commit e push juntos seguem a regra do commit', [mudanca(1)], analisa('git commit -am "feat: x" && git push'), SEM_FATOS, 'nega: verde'],
	['commit pelo texto bruto com código na árvore', [], analisa('timeout 60 git commit -m x'), fatosCom({ arvore: ['src/a.js'] }), 'nega: verde'],
	['índice ilegível', [], COMMIT, fatosCom({ indice: null }), 'nega: verde, leitura'],
	['árvore ilegível com -a', [], analisa('git commit -a -m "chore: x"'), fatosCom({ arvore: null }), 'nega: verde, leitura'],
	['subagente ilegível e commit', [], COMMIT, fatosCom({ subagentesIlegiveis: 1 }), 'nega: verde'],
	['subagente ilegível e push', [], PUSH, fatosCom({ subagentesIlegiveis: 1 }), 'nega: verde'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide([...AVALIADO, ...eventos], acao, fatos))), esperado);
const DESLIGOU = fatosCom({ desligados: [{ arquivo: 'a.test.js', linha: "it.skip('x')" }] });
const justificou = (min, valida = true) => evento.avaliacao(T(min), 'teste-desligado', valida);
for (const [nome, eventos, acao, fatos, esperado] of [
	['commit que desliga teste', [mudanca(1), verde(2)], COMMIT, DESLIGOU, 'nega: desligado'],
	['commit que desliga teste, com motivo', [mudanca(1), verde(2), justificou(3)], COMMIT, DESLIGOU, 'libera'],
	['motivo vazio', [mudanca(1), verde(2), justificou(3, false)], COMMIT, DESLIGOU, 'nega: desligado'],
	['motivo de janela já publicada', [mudanca(1), justificou(1.5), verde(2), publicacao(3), mudanca(4), verde(5)], COMMIT, DESLIGOU, 'nega: desligado'],
	['chore também é barrado', [mudanca(1), verde(2)], analisa('git commit -m "chore: x"'), DESLIGOU, 'nega: desligado'],
	['git ilegível não barra', [mudanca(1), verde(2)], COMMIT, fatosCom({ desligados: null }), 'libera'],
	['nenhum marcador', [mudanca(1), verde(2)], COMMIT, fatosCom({ desligados: [] }), 'libera'],
	['escrita e commit no mesmo comando', [mudanca(1), verde(2), justificou(3)], COMMIT, fatosCom({ desligados: [], escreveNoCommit: true }), 'nega: escritaNoCommit'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide([...AVALIADO, ...eventos], acao, fatos))), esperado);
for (const [comando, esperado] of [
	['sed -i "s/it(/it.skip(/" tests/b.test.js && git commit -am "feat: x"', '[null]'],
	['echo x > ../outra.txt && git commit -m "feat: x"', '["../outra.txt"]'],
	['echo x > $ALVO && git commit -m "feat: x"', '[null]'],
	['echo x > /dev/null && git commit -m "feat: x"', '[]'],
	['git add tests/b.test.js && git commit -m "feat: x"', '[]'],
	['git commit -m "feat: x" && npm test && git push', '[]'],
	['npm test && git push', '[]'],
]) espera(`analisa: escritas antes do commit em ${comando}`, JSON.stringify(analisa(comando).escritasAntesDoCommit.map((p) => p && p.replace(/\\/g, '/'))), esperado);
const ACEITE = fatosCom({ indice: ['src/a.js'], prova: { teste: 'npm test', risco: ['hooks'], focado: ['npx vitest run'], aceite: ['features'] } });
const SEM_ACEITE = fatosCom({ indice: ['src/a.js'], prova: { teste: 'npm test', risco: ['hooks'], semAceite: 'biblioteca sem usuário de fora' } });
const comAceite = (focadoDaProva, aceite) => fatosCom({ indice: ['src/a.js'], prova: { teste: 'npm test', risco: ['hooks'], focado: focadoDaProva, aceite } });
const RAIZ_ABS = path.join(os.tmpdir(), 'proj');
const ABSOLUTO = path.join(RAIZ_ABS, 'features', 'login.test.js');
const naoVale = (min, valida = true) => evento.avaliacao(T(min), 'aceite', valida);
const doAceite = (min, passou, comando = 'npx vitest run features/login.test.js') => evento.focado(T(min), passou, undefined, comando);
const mudaAceite = (min) => mudanca(min, 'features/login.test.js');
for (const [nome, eventos, acao, fatos, esperado] of [
	['feat sem teste de aceite', [mudanca(1), verde(2)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['feat com aceite vermelho e depois verde', [mudaAceite(1), doAceite(2, false), mudanca(3), doAceite(4, true), verde(5)], COMMIT, ACEITE, 'libera'],
	['aceite vermelho, verde e vermelho de novo', [mudaAceite(1), doAceite(2, false), mudanca(3), doAceite(4, true), doAceite(4.5, false), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['aceite verde só em outra worktree', [mudaAceite(1), doAceite(2, false), mudanca(3), focado(4, true, 'npx vitest run features/login.test.js', '/outra'), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['aceite verde depois de um vermelho em outra worktree', [mudaAceite(1), doAceite(2, false), mudanca(3), doAceite(4, true), focado(4.5, false, 'npx vitest run features/login.test.js', '/outra'), verde(5)], COMMIT, ACEITE, 'libera'],
	['aceite verde na worktree da prova da suíte', [mudaAceite(1), focado(2, false, 'npx vitest run features/login.test.js', 'ali'), mudanca(3), focado(4, true, 'npx vitest run features/login.test.js', 'ali')], COMMIT, fatosCom({ ...ACEITE, raiz: 'aqui', provado: { raiz: 'ali', passou: true } }), 'libera'],
	['aceite verde antes do vermelho', [mudaAceite(1), doAceite(2, true), mudanca(3), doAceite(4, false), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['aceite mudado sem rodar vermelho', [mudaAceite(1), mudanca(3), doAceite(4, true), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['aceite vermelho sem o verde do mesmo comando', [mudaAceite(1), doAceite(2, false), mudanca(3), doAceite(4, true, 'npx vitest run features'), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['vermelho focado fora dos caminhos de aceite', [mudaAceite(1), doAceite(2, false, 'npx vitest run src/a.test.js'), mudanca(3), doAceite(4, true, 'npx vitest run src/a.test.js'), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['aceite rodado sem mudar o teste de aceite', [mudanca(1), doAceite(2, false), mudanca(3), doAceite(4, true), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['teste de aceite já no índice', [doAceite(2, false), mudanca(3), doAceite(4, true), verde(5)], COMMIT, fatosCom({ ...ACEITE, indice: ['src/a.js', 'features/login.test.js'] }), 'libera'],
	['vermelho de uma janela já publicada', [mudaAceite(1), doAceite(2, false), verde(2.5), publicacao(2.6), mudanca(3), doAceite(4, true), verde(5)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['não vale com motivo', [mudanca(1), verde(2), naoVale(3)], COMMIT, ACEITE, 'libera'],
	['não vale sem motivo', [mudanca(1), verde(2), naoVale(3, false)], COMMIT, ACEITE, 'nega: testeDeAceite'],
	['fix não pede aceite', [vermelho(1), mudanca(2), verde(3)], FIX, ACEITE, 'libera'],
	['chore não pede aceite', [mudanca(1), verde(2)], analisa('git commit -m "chore: x"'), ACEITE, 'libera'],
	['assunto ilegível pede aceite', [mudanca(1), verde(2)], analisa('git commit -m "$MSG"'), ACEITE, 'nega: testeDeAceite'],
	['feat só de log não pede aceite', [], COMMIT, fatosCom({ ...ACEITE, indice: ['decisions.tsv'] }), 'libera'],
	['push com feat de subagente pede aceite', [commitDeSubagente(1), verde(2)], PUSH, ACEITE, 'nega: testeDeAceite'],
	['projeto com semAceite', [mudanca(1), verde(2)], COMMIT, SEM_ACEITE, 'libera'],
	['aceite citado por caminho absoluto', [mudaAceite(1), focado(2, false, `npx vitest run ${ABSOLUTO}`, RAIZ_ABS), mudanca(3), focado(4, true, `npx vitest run ${ABSOLUTO}`, RAIZ_ABS), { ...verde(5), raiz: RAIZ_ABS }], COMMIT, fatosCom({ ...ACEITE, raiz: RAIZ_ABS }), 'libera'],
	['aceite citado com ::nodeid do pytest', [mudanca(1, 'features/t.py'), focado(2, false, 'uv run pytest features/t.py::test_ok'), mudanca(3), focado(4, true, 'uv run pytest features/t.py::test_ok'), verde(5)], COMMIT, comAceite(['uv run pytest'], ['features/t.py']), 'libera'],
	['aceite citado com :linha', [mudanca(1, 'features/login.feature'), focado(2, false, 'npx cucumber-js features/login.feature:12'), mudanca(3), focado(4, true, 'npx cucumber-js features/login.feature:12'), verde(5)], COMMIT, comAceite(['npx cucumber-js'], ['features/login.feature']), 'libera'],
	['o prefixo do focado não cita o aceite', [mudanca(1, 'e2e/login.test.js'), focado(2, false, 'node e2e/run.js src/a.test.js'), mudanca(3), focado(4, true, 'node e2e/run.js src/a.test.js'), verde(5)], COMMIT, comAceite(['node e2e/run.js'], ['e2e']), 'nega: testeDeAceite'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide([...AVALIADO, ...eventos], acao, fatos))), esperado);
const DOCS = fatosCom({ prova: { teste: 'npm test', risco: ['hooks'], semTeste: ['docs', 'README.md'] } });
const docsCom = (mais) => ({ ...DOCS, ...mais });
const DOC = analisa('git commit -m "docs: x"');
for (const [nome, eventos, acao, fatos, esperado] of [
	['fix com vermelho e verde focados e o completo verde', [focado(1, false), mudanca(2), focado(3, true), verde(4)], FIX, SEM_FATOS, 'libera'],
	['fix com vermelho focado sem o verde dele', [focado(1, false), mudanca(2), verde(4)], FIX, SEM_FATOS, 'nega: vermelho'],
	['fix com o verde focado de outro comando', [focado(1, false), mudanca(2), focado(3, true, 'npx vitest run b.test.js'), verde(4)], FIX, SEM_FATOS, 'nega: vermelho'],
	['fix com o verde focado antes do vermelho', [focado(1, true), focado(2, false), mudanca(3), verde(4)], FIX, SEM_FATOS, 'nega: vermelho'],
	['fix com vermelho focado de uma mudança já publicada', [focado(1, false), mudanca(2), verde(3), publicacao(4), mudanca(5), focado(6, true), verde(7)], FIX, SEM_FATOS, 'nega: vermelho'],
	['o verde focado não prova o projeto', [mudanca(1), focado(2, true)], COMMIT, SEM_FATOS, 'nega: verde'],
	['o vermelho focado não derruba o verde completo', [mudanca(1), verde(2), focado(3, false)], COMMIT, SEM_FATOS, 'libera'],
	['fix com o verde focado só em outra worktree', [focado(1, false, undefined, 'aqui'), mudanca(2), focado(3, true, undefined, 'outra'), { ...verde(4), raiz: 'aqui' }], FIX, fatosCom({ raiz: 'aqui' }), 'nega: vermelho'],
	['só documentação sem teste', [mudanca(1, 'docs/a.md')], DOC, docsCom({ indice: ['docs/a.md'] }), 'libera'],
	['documentação e log', [mudanca(1, 'README.md')], DOC, docsCom({ indice: ['README.md', 'decisions.tsv'] }), 'libera'],
	['documentação depois do verde não o derruba', [mudanca(1), verde(2), mudanca(3, 'docs/a.md')], COMMIT, docsCom({ indice: ['src/a.js', 'docs/a.md'] }), 'libera'],
	['documentação junto de código sem teste', [mudanca(1, 'docs/a.md')], DOC, docsCom({ indice: ['docs/a.md', 'src/a.js'] }), 'nega: verde'],
	['documentação no índice e código mudado na janela', [mudanca(1)], DOC, docsCom({ indice: ['docs/a.md'] }), 'nega: verde'],
	['md fora dos caminhos declarados', [mudanca(1, 'regras/a.md')], DOC, docsCom({ indice: ['regras/a.md'] }), 'nega: verde'],
	['documentação sem caminho declarado', [mudanca(1, 'docs/a.md')], DOC, fatosCom({ indice: ['docs/a.md'] }), 'nega: verde'],
	['git add de documentação no mesmo comando', [], analisa('git add docs/a.md && git commit -m "docs: x"'), docsCom({ nomeados: ['docs/a.md'], arvore: ['docs/a.md'] }), 'libera'],
	['git add de caminho que o portão não sabe ler', [], analisa('git add . && git commit -m "docs: x"'), docsCom({ nomeados: [null], arvore: ['docs/a.md'] }), 'nega: verde'],
	['-a com documentação e código', [], analisa('git commit -am "docs: x"'), docsCom({ arvore: ['docs/a.md', 'src/a.js'] }), 'nega: verde'],
	['-a só com documentação', [], analisa('git commit -am "docs: x"'), docsCom({ arvore: ['docs/a.md'] }), 'libera'],
	['commit de subagente conta, qualquer que seja o arquivo', [commitDeSubagente(1)], PUSH, DOCS, 'nega: verde'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide([...AVALIADO, ...eventos], acao, fatos))), esperado);
for (const [nome, eventos, acao, fatos, esperado] of [
	['feat sem avaliação', [mudanca(1), verde(2)], COMMIT, SEM_FATOS, 'nega: propriedade'],
	['feat com as duas avaliações', [mudanca(1), verde(2), avaliou(3, 'propriedade'), avaliou(4, 'mutacao')], COMMIT, SEM_FATOS, 'libera'],
	['feat fora de risco não pede mutação', [mudanca(1), verde(2), avaliou(3, 'propriedade')], COMMIT, SEM_FATOS, 'libera'],
	['feat em caminho de risco pede mutação', [risco(1), verde(2), agente(2.5), avaliou(3, 'propriedade')], COMMIT, SEM_FATOS, 'nega: mutacao'],
	['feat em caminho de risco pede mutação sem pedir revisão', [risco(1), verde(2), avaliou(3, 'propriedade')], COMMIT, fatosCom({ prova: { teste: 'npm test', risco: ['hooks'], revisao: false } }), 'nega: mutacao'],
	['feat em caminho de risco com mutação avaliada', [risco(1), verde(2), agente(2.5), avaliou(3, 'propriedade'), avaliou(4, 'mutacao')], COMMIT, SEM_FATOS, 'libera'],
	['risco só no índice pede mutação', [mudanca(1), verde(2), agente(2.5), avaliou(3, 'propriedade')], COMMIT, fatosCom({ indice: ['hooks/a.js'] }), 'nega: mutacao'],
	['refactor em caminho de risco não pede mutação', [risco(1), verde(2), agente(2.5)], analisa('git commit -m "refactor: x"'), SEM_FATOS, 'libera'],
	['projeto sem risco declarado não pede mutação', [risco(1), verde(2), avaliou(3, 'propriedade')], COMMIT, fatosCom({ prova: { teste: 'npm test', risco: [] } }), 'libera'],
	['feat com avaliação incompleta', [mudanca(1), verde(2), avaliou(3, 'propriedade', false), avaliou(4, 'mutacao')], COMMIT, SEM_FATOS, 'nega: propriedade'],
	['avaliação de uma janela já publicada', [mudanca(1), verde(2), avaliou(2.1, 'propriedade'), avaliou(2.2, 'mutacao'), publicacao(3), mudanca(4), verde(5)], COMMIT, SEM_FATOS, 'nega: propriedade'],
	['commits seguidos usam a mesma avaliação', [mudanca(1), verde(2), avaliou(2.1, 'propriedade'), avaliou(2.2, 'mutacao'), publicacao(3)], COMMIT, fatosCom({ indice: ['src/b.js'] }), 'libera'],
	['refactor não pede avaliação', [mudanca(1), verde(2)], analisa('git commit -m "refactor: x"'), SEM_FATOS, 'libera'],
	['fix também pede avaliação', [vermelho(1), mudanca(2), verde(3)], FIX, SEM_FATOS, 'nega: propriedade'],
	['push de feat de subagente pede avaliação', [commitDeSubagente(1), verde(2)], PUSH, SEM_FATOS, 'nega: propriedade'],
	['push de commit de subagente com assunto ilegível', [evento.commitDeSubagente(T(1), 'git commit -m "$MSG"', 'subagente'), verde(2)], PUSH, SEM_FATOS, 'nega: propriedade'],
	['push de commit de subagente com o assunto num arquivo', [evento.commitDeSubagente(T(1), 'git commit -F msg.txt', 'subagente'), verde(2)], PUSH, SEM_FATOS, 'nega: propriedade'],
	['push de commit de subagente com assunto por substituição', [evento.commitDeSubagente(T(1), 'git commit -m "$(cat msg.txt)"', 'subagente'), verde(2)], PUSH, SEM_FATOS, 'nega: propriedade'],
	['push de commit de subagente com variável no heredoc', [evento.commitDeSubagente(T(1), 'git commit -F - <<EOF\n$MSG\nEOF', 'subagente'), verde(2)], PUSH, SEM_FATOS, 'nega: propriedade'],
	['só log com assunto ilegível depois de um chore de código', [mudanca(1), verde(2), publicacao(3)], analisa('git commit'), fatosCom({ indice: ['decisions.tsv'] }), 'libera'],
	['só documentação com assunto ilegível depois de um chore de código', [mudanca(1), verde(2), publicacao(3)], analisa('git commit -m "$MSG"'), docsCom({ indice: ['docs/a.md'] }), 'libera'],
	['push de chore de subagente não pede avaliação', [evento.commitDeSubagente(T(1), 'git commit -m "chore: b"', 'subagente'), verde(2)], PUSH, SEM_FATOS, 'libera'],
	['feat só de documentação não pede avaliação', [mudanca(1, 'docs/a.md')], COMMIT, docsCom({ indice: ['docs/a.md'] }), 'libera'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide(eventos, acao, fatos))), esperado);
for (const [comando, esperado] of [
	['git add docs/a.md && git commit -m "docs: x"', 'docs/a.md'],
	['cd docs && git add a.md && git commit -m "docs: x"', 'docs/a.md'],
	['cd docs && git add ../src/a.js && git commit -m "docs: x"', 'src/a.js'],
	['git -C docs add a.md && git commit -m "docs: x"', 'docs/a.md'],
	['git commit -m "docs: x" -- docs/a.md', 'docs/a.md'],
	['git add -A docs && git commit -m "docs: x"', '?'],
	['git add . && git commit -m "docs: x"', '.'],
	['cd docs && git add :/ && git commit -m "docs: x"', '?'],
	['git add docs/{a,../../src/a.js} && git commit -m "docs: x"', '?'],
	['git add docs/$X && git commit -m "docs: x"', '?'],
	['cd docs && cd $X && git add a.js && git commit -m "docs: x"', '?'],
	['git rm docs/a.md && git commit -m "docs: x"', '?'],
	['node gera.js && git add docs/a.md && git commit -m "docs: x"', 'docs/a.md ?'],
]) espera(`nomeados(${JSON.stringify(comando)})`, tenta(() => [...new Set(analisa(comando).nomeados.map((n) => (n === null ? '?' : n.replace(/\\/g, '/'))))].join(' ')), esperado);
for (const [mensagem, ok] of [
	['fix(hooks): arruma coisa', true],
	['feat: x', true],
	['feat!: quebra a API', true],
	['refactor(guard e portão)!: x', true],
	['revert: "feat: x"', true],
	['arruma coisa', false],
	['Feat: x', false],
	['feat:x', false],
	['feat(): x', false],
	['wip: x', false],
	['feat: ', false],
	['fixup! feat: x', true],
	['squash! qualquer coisa', true],
	['amend! feat: x', true],
	["Merge branch 'x' into y", true],
	['Revert "feat: x"', true],
	['Mergeado: x', false],
	['Revert x', false],
]) espera(`mensagem ${JSON.stringify(mensagem)}`, String(decide([], { ...COMMIT, mensagens: [mensagem] }, SEM_FATOS).libera), String(ok));

{
	const t0 = Date.now();
	const a = analisa(`foo ${'gh '.repeat(5000)}x`);
	espera('analisa: 5 mil palavras gh levam menos de 1 s', Date.now() - t0 < 1000 && a.brutos.size === 0, true);
}
espera('decide: 300 mil eventos não estouram a pilha', tenta(() => veredito(decide(new Array(300000).fill(mudanca(1)), COMMIT, SEM_FATOS))), 'nega: verde, propriedade');

const { leProva, emRisco, ehOTeste, ehFocado } = require(path.join(__dirname, '..', 'hooks', 'prova.js'));
for (const [arquivo, riscos, esperado] of [
	['hooks/a.js', ['hooks'], true],
	['hooks\\a.js', ['hooks/'], true],
	['Hooks/a.js', ['./hooks'], true],
	['hooks2/a.js', ['hooks'], false],
	['src/hooks/a.js', ['hooks'], false],
	['hooks/a.js', ['hooks/a.js'], true],
	['hooks/b.js', ['hooks/a.js'], false],
	['x.js', ['.'], true],
	['x.js', [], false],
]) espera(`emRisco(${arquivo}, ${JSON.stringify(riscos)})`, emRisco(arquivo, riscos), esperado);
for (const [comando, esperado] of [
	['npm test', true],
	['  npm test  ', true],
	['npm test 2>&1', true],
	['npm test | tail -5', false],
	['npm test; true', false],
	['npm test || true', false],
	['npm test &', false],
	['cd x && npm test', false],
	['npm test -- --grep x', false],
	['echo npm test', false],
]) espera(`ehOTeste(${JSON.stringify(comando)})`, ehOTeste(comando, 'npm test'), esperado);
espera('ehOTeste sem comando declarado', ehOTeste('', undefined), false);
espera('ehOTeste com lint e teste encadeados', ehOTeste('npm run lint && npm test', 'npm run lint && npm test'), true);
for (const [comando, esperado] of [
	['npx vitest run a.test.js', true],
	['npx vitest run a.test.js 2>&1', true],
	['npx vitest run', false],
	['npx vitest runa.test.js', false],
	['npx vitest run a.test.js | tail', false],
	['npx vitest run a.test.js && true', false],
	['npx vitest run a.test.js || true', false],
	['npx vitest run $(false)', false],
	['npx vitest run -t "a|b"', true],
	["npx vitest run -t 'a;b&c'", true],
	['npx vitest run -t "a$(false)b"', false],
	["npx vitest run \\'a | tail\\'", false],
	['npx vitest run "a" | tail "b"', false],
	['npx vitest run a.test.js &', false],
	['uv run pytest tests/a.py', true],
	['uv run ruff check', false],
	['cd x && npx vitest run a.test.js', false],
]) espera(`ehFocado(${JSON.stringify(comando)})`, tenta(() => ehFocado(comando, ['npx vitest run', 'uv run pytest'])), esperado);
espera('ehFocado sem prefixo declarado', tenta(() => ehFocado('npm test', undefined)), false);
espera('ehOTeste sem o lint declarado', ehOTeste('npm test', 'npm run lint && npm test'), false);

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-portao-')));
const repo = path.join(base, 'repo');
fs.mkdirSync(repo);
const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
git('init', '-q');
git('config', 'user.email', 't@t');
git('config', 'user.name', 't');
fs.writeFileSync(path.join(repo, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\n');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
const CONFIG = path.join(repo, '.claude', 'alicerce.json');
const declara = (conteudo) => fs.writeFileSync(CONFIG, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
fs.mkdirSync(path.dirname(CONFIG));
for (const [nome, conteudo, esperado] of [
	['ausente', undefined, 'ausente'],
	['JSON quebrado', '{', 'ilegivel'],
	['null', 'null', 'comando'],
	['sem teste', {}, 'comando'],
	['teste que não é texto', { teste: ['npm test'] }, 'comando'],
	['teste vazio', { teste: ' ' }, 'comando'],
	['teste com pipe', { teste: 'npm test | tail' }, 'comando'],
	['teste com ||', { teste: 'npm test || true' }, 'comando'],
	['teste com ;', { teste: 'npm test; true' }, 'comando'],
	['teste com quebra de linha', { teste: 'npm test\ntrue' }, 'comando'],
	['teste em segundo plano', { teste: 'npm test &' }, 'comando'],
	['sem lint', { teste: 'npm test' }, 'lint'],
	['lint fora do teste', { lint: 'npm run lint', teste: 'npm test' }, 'lint'],
	['só lint, sem teste', { lint: 'npm run lint', teste: 'npm run lint' }, 'lint'],
	['lint vazio', { lint: '', teste: 'npm test' }, 'lint'],
	['semLint sem motivo', { semLint: ' ', teste: 'npm test' }, 'lint'],
	['semLint que não é texto', { semLint: true, teste: 'npm test' }, 'lint'],
	['semLint com motivo', { semLint: 'a linguagem não tem lint', teste: 'npm test', semAceite: 'x' }, 'npm test []'],
	['lint no fim do teste', { lint: 'npm run lint', teste: 'npm test && npm run lint', semAceite: 'x' }, 'npm test && npm run lint []'],
	['lint com dois comandos', { lint: 'ruff check && mypy .', teste: 'ruff check && mypy . && pytest', semAceite: 'x' }, 'ruff check && mypy . && pytest []'],
	['lint só como parte de outro comando', { lint: 'ruff check', teste: 'echo ruff check && pytest' }, 'lint'],
	['semTeste que não é lista', { semLint: 'x', teste: 'npm test', semTeste: 'docs' }, 'semTeste'],
	['semTeste com a raiz', { semLint: 'x', teste: 'npm test', semTeste: ['.'] }, 'semTeste'],
	['semTeste que sai do projeto', { semLint: 'x', teste: 'npm test', semTeste: ['docs/../..'] }, 'semTeste'],
	['semTeste dentro do risco', { semLint: 'x', teste: 'npm test', risco: ['hooks'], semTeste: ['hooks/README.md'] }, 'semTeste'],
	['semTeste que contém o risco', { semLint: 'x', teste: 'npm test', risco: ['docs/legal'], semTeste: ['docs'] }, 'semTeste'],
	['semTeste que contém a própria configuração', { semLint: 'x', teste: 'npm test', semTeste: ['.claude'] }, 'semTeste'],
	['focado com &&', { semLint: 'x', teste: 'npm test', focado: 'true && npm test' }, 'focado'],
	['focado em lista vazia', { semLint: 'x', teste: 'npm test', focado: [], semAceite: 'x' }, 'npm test []'],
	['focado em lista com item vazio', { semLint: 'x', teste: 'npm test', focado: ['npx vitest run', ''] }, 'focado'],
	['focado vazio', { semLint: 'x', teste: 'npm test', focado: '' }, 'focado'],
	['risco que não é lista', { semLint: 'x', teste: 'npm test', risco: 'hooks' }, 'risco'],
	['risco com item vazio', { semLint: 'x', teste: 'npm test', risco: [''] }, 'risco'],
	['revisao que é texto', { semLint: 'x', teste: 'npm test', risco: ['hooks'], revisao: 'true', semAceite: 'x' }, 'revisao'],
	['revisao que é número', { semLint: 'x', teste: 'npm test', risco: ['hooks'], revisao: 1, semAceite: 'x' }, 'revisao'],
	['lint e teste', { lint: 'npm run lint', teste: ' npm run lint && npm test 2>&1 ', semAceite: 'x' }, 'npm run lint && npm test []'],
	['sem aceite nem semAceite', { semLint: 'x', teste: 'npm test' }, 'aceite'],
	['semAceite sem motivo', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', semAceite: ' ' }, 'aceite'],
	['aceite vazio', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: [] }, 'aceite'],
	['aceite com item vazio', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: [''] }, 'aceite'],
	['aceite que não é lista', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: 'features' }, 'aceite'],
	['aceite e semAceite juntos', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: ['features'], semAceite: 'x' }, 'aceite'],
	['aceite dentro do semTeste', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: ['docs/aceite'], semTeste: ['docs'] }, 'aceite'],
	['aceite que sai do projeto', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: ['../features'] }, 'aceite'],
	['aceite sem focado', { semLint: 'x', teste: 'npm test', aceite: ['features'] }, 'aceite'],
	['aceite declarado', { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: ['features'] }, 'npm test []'],
	['teste e risco, com BOM', '\uFEFF{"semLint":"x","teste":"npm test","risco":["hooks"],"semAceite":"x"}', 'npm test ["hooks"]'],
]) {
	if (conteudo !== undefined) declara(conteudo);
	const p = leProva([path.join(base, 'nada'), repo]);
	espera(`leProva: ${nome}`, p.problema ?? `${p.teste} ${JSON.stringify(p.risco)}`, esperado);
}
for (const [declarada, esperada] of [[undefined, false], [false, false], [true, true]]) {
	declara({ semLint: 'x', teste: 'npm test', revisao: declarada, semAceite: 'x' });
	espera(`leProva: revisao ${declarada}`, leProva([repo]).revisao, esperada);
}
declara({ semLint: 'x', teste: 'npm test', focado: 'npx vitest run', aceite: ['features', 'e2e/'] });
espera('leProva: devolve os caminhos de aceite', JSON.stringify(leProva([repo]).aceite), '["features","e2e/"]');
declara({ semLint: 'x', teste: 'npm test', focado: ['npx vitest run', 'npm test --'], risco: ['hooks'], revisao: true, semTeste: ['docs'], semAceite: 'x' });
git('add', '.');
git('commit', '-q', '-m', 'chore: base');
const tr = path.join(base, 'sessao.jsonl');
const pastaSub = path.join(base, 'sessao', 'subagents');

let relogio = Date.parse('2026-03-01T10:00:00Z');
let ids = 0;
const ts = () => new Date((relogio += 1000)).toISOString();
const usuario = (conteudo) => ({ type: 'user', timestamp: ts(), message: { role: 'user', content: conteudo } });
const uso = (name, input, id = `toolu_${++ids}`) => ({ type: 'assistant', timestamp: ts(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
const resultado = (id, texto, erro) => usuario([{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: texto }], ...(erro ? { is_error: true } : {}) }]);
const aviso = (id, status) => `<task-notification>\n<task-id>x</task-id>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n<summary>Agent "r" ${status}</summary>\n</task-notification>`;
const naFila = (id) => ({ type: 'attachment', timestamp: ts(), attachment: { type: 'queued_command', prompt: aviso(id, 'completed'), commandMode: 'task-notification' } });
function chamada(input, fim = 'sincrono') {
	const u = uso('Agent', { description: 'd', effort: 'high', ...input });
	const id = u.message.content[0].id;
	if (fim === 'erro') return [u, resultado(id, 'model inválido', true)];
	if (fim === 'sincrono') return [u, resultado(id, 'achados: 0')];
	const lancado = resultado(id, 'Async agent launched successfully.\nagentId: a1');
	const depois = { async: [], notificado: [usuario(aviso(id, 'completed'))], fila: [naFila(id)], falhou: [usuario(aviso(id, 'failed'))] }[fim];
	return [u, lancado, ...depois];
}
const leitura = (fim, prompt = 'Papel: revisao\nleia o diff', model = 'opus') => chamada({ subagent_type: 'general-purpose', prompt, model }, fim);
function testa({ comando = 'npm test', saida = 'ok', erro = false, cwd, noFundo, status, resumo } = {}) {
	const u = uso('Bash', { command: comando });
	const id = u.message.content[0].id;
	const r = resultado(id, noFundo ? 'Command running in background with ID: b1.' : saida, erro);
	const fim = status && usuario(`<task-notification>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n<summary>Background command "npm test" ${resumo}</summary>\n</task-notification>`);
	return [{ ...u, ...(cwd && { cwd }) }, { ...r, ...(noFundo && { toolUseResult: { backgroundTaskId: 'b1' } }) }, ...(fim ? [fim] : [])];
}
const PASSOU_NO_FUNDO = { noFundo: true, status: 'completed', resumo: 'completed (exit code 0)' };
const FALHOU_NO_FUNDO = { noFundo: true, status: 'failed', resumo: 'failed with exit code 1' };
const falhou = () => testa({ saida: 'Exit code 1\n1 falha', erro: true });
const editaNoRepo = () => uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' });
function commitAceito(comando = 'git commit -m "feat: x"') {
	const u = uso('Bash', { command: comando });
	return [u, resultado(u.message.content[0].id, '[master abc] feat: x')];
}
const bash = (comando, saida = 'ok', erro = false) => {
	const u = uso('Bash', { command: comando });
	return [u, resultado(u.message.content[0].id, saida, erro)];
};
const LOG_JS = path.join(__dirname, '..', 'scripts', 'log.js').replace(/\\/g, '/');
const avaliaNoLog = (tipo, result = 'não vale', { why = 'só texto', evidence = '-' } = {}) => {
	const u = uso('Bash', { command: `node ${LOG_JS} decisions.tsv ${tipo} "avaliei" "${why}" "${evidence}" "${result}"` });
	return [u, resultado(u.message.content[0].id, '')];
};
const noFuturo = (linhas) => linhas.map((l) => ({ ...l, timestamp: '2026-03-03T00:00:00.000Z' }));
const transcript = (...partes) => transcriptCru(...partes, noFuturo([...avaliaNoLog('propriedade'), ...avaliaNoLog('mutacao')]));
function transcriptCru(...partes) {
	fs.writeFileSync(tr, [{ ...usuario('oi'), timestamp: '2026-03-01T00:00:00.000Z' }, ...partes.flat()].map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function subagente(...partes) {
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
	fs.mkdirSync(pastaSub, { recursive: true });
	fs.writeFileSync(path.join(pastaSub, 'agent-1.jsonl'), partes.flat().map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function portao(comando, extra = {}) {
	const r = spawnSync('node', [PORTAO], { input: typeof extra === 'string' ? extra : JSON.stringify({ session_id: 's', transcript_path: tr, cwd: repo, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando }, ...extra }), encoding: 'utf8' });
	if (r.status !== 0) return { veredito: `exit ${r.status}`, motivo: r.stderr };
	if (!r.stdout.trim()) return { veredito: 'livre', motivo: '' };
	const o = JSON.parse(r.stdout);
	if (o.hookSpecificOutput) return { veredito: o.hookSpecificOutput.permissionDecision, motivo: o.hookSpecificOutput.permissionDecisionReason };
	return { veredito: o.systemMessage ? 'avisa' : 'livre', motivo: o.systemMessage || '' };
}
const v = (comando, extra) => portao(comando, extra).veredito;

fs.writeFileSync(path.join(repo, 'a.js'), '2\n');
git('add', 'a.js');
transcript();
espera('portão: código no índice, sem teste', v('git commit -m "feat: x"'), 'deny');
const negado = portao('git commit -m "feat: x"').motivo;
espera('portão: motivo cita o comando de teste', String(negado.includes('`npm test`')), 'true');
espera('portão: motivo aponta o playbook', String(negado.includes(path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md'))), 'true');
espera('portão: motivo explica a janela', String(negado.includes('última publicação aceita')), 'true');
espera('portão: motivo dá a saída do usuário', String(negado.includes('! git commit')), 'true');
for (const [nome, partes, esperado] of [
	['teste verde depois da mudança', () => testa(), 'livre'],
	['teste com 2>&1', () => testa({ comando: 'npm test 2>&1' }), 'livre'],
	['teste com pipe', () => testa({ comando: 'npm test | tail -5' }), 'deny'],
	['teste vermelho', () => falhou(), 'deny'],
	['teste que não existe', () => testa({ saida: 'Exit code 127\nnpm: command not found', erro: true }), 'deny'],
	['teste encerrado por sinal', () => testa({ saida: 'Exit code 143', erro: true }), 'deny'],
	['teste negado por hook', () => testa({ saida: 'PreToolUse:Bash hook error: x', erro: true }), 'deny'],
	['teste no fundo com saída -1', () => testa({ noFundo: true, status: 'completed', resumo: 'completed (exit code -1)' }), 'deny'],
	['teste na raiz', () => testa({ cwd: repo }), 'livre'],
	['teste fora da raiz', () => testa({ cwd: path.join(repo, 'sub') }), 'deny'],
	['teste ainda sem resultado', () => testa().slice(0, 1), 'deny'],
	['teste no fundo, sem notificação', () => testa({ noFundo: true }), 'deny'],
	['teste no fundo que passou', () => testa(PASSOU_NO_FUNDO), 'livre'],
	['teste no fundo que falhou', () => testa(FALHOU_NO_FUNDO), 'deny'],
	['teste no fundo, encerrado', () => testa({ noFundo: true, status: 'killed', resumo: 'was stopped' }), 'deny'],
]) {
	transcript(editaNoRepo(), partes());
	espera(`portão: ${nome}`, v('git commit -m "feat: x"'), esperado);
}
for (const [nome, partes, esperado] of [
	['vermelho e verde', () => falhou(), 'livre'],
	['nenhum vermelho', () => [], 'deny'],
	['saída 125, a última que é vermelho', () => testa({ saida: 'Exit code 125', erro: true }), 'livre'],
	['saída 126, a primeira que não é vermelho', () => testa({ saida: 'Exit code 126', erro: true }), 'deny'],
	['vermelho no fundo', () => testa(FALHOU_NO_FUNDO), 'livre'],
	['comando que não existe, que não é vermelho', () => testa({ saida: 'Exit code 127\nnpm: command not found', erro: true }), 'deny'],
	['teste negado por hook, que não é vermelho', () => testa({ saida: 'PreToolUse:Bash hook error: x', erro: true }), 'deny'],
	['teste recusado pelo usuário, que não é vermelho', () => testa({ saida: 'Permission for this action was denied', erro: true }), 'deny'],
]) {
	transcript(partes(), editaNoRepo(), testa());
	espera(`portão: fix com ${nome}`, v('git commit -m "fix: x"'), esperado);
}
for (const [nome, partes, esperado] of [
	['vermelho e verde focados', () => [testa({ comando: 'npm test -- a', saida: 'Exit code 1', erro: true }), editaNoRepo(), testa({ comando: 'npm test -- a' }), testa()], 'livre'],
	['vermelho focado sem o verde dele', () => [testa({ comando: 'npm test -- a', saida: 'Exit code 1', erro: true }), editaNoRepo(), testa()], 'deny'],
	['vermelho focado com pipe', () => [testa({ comando: 'npm test -- a | tail', saida: 'Exit code 1', erro: true }), editaNoRepo(), testa({ comando: 'npm test -- a' }), testa()], 'deny'],
]) {
	transcript(...partes());
	espera(`portão: fix com ${nome}`, v('git commit -m "fix: x"'), esperado);
}
for (const [nome, partes, esperado] of [
	['nenhuma avaliação', () => [], 'deny'],
	['as duas com motivo', () => [avaliaNoLog('propriedade'), avaliaNoLog('mutacao')], 'livre'],
	['as duas rodadas, com evidência', () => [avaliaNoLog('propriedade', 'rodou', { evidence: 'a.test.js' }), avaliaNoLog('mutacao', 'rodou', { evidence: 'npx stryker' })], 'livre'],
	['fase e resultado com outra grafia', () => [avaliaNoLog('Propriedade', 'Nao vale'), avaliaNoLog('mutação')], 'livre'],
	['rodou sem evidência', () => [avaliaNoLog('propriedade', 'rodou', { evidence: ' ' }), avaliaNoLog('mutacao')], 'deny'],
	['não vale sem motivo', () => [avaliaNoLog('propriedade', 'não vale', { why: '' }), avaliaNoLog('mutacao')], 'deny'],
	['rodou com evidência vazia de sentido', () => [avaliaNoLog('propriedade', 'rodou', { evidence: '-' }), avaliaNoLog('mutacao')], 'deny'],
	['não vale com motivo vazio de sentido', () => [avaliaNoLog('propriedade', 'não vale', { why: '-' }), avaliaNoLog('mutacao')], 'deny'],
	['o log depois de true ||', () => [bash(`true || node ${LOG_JS} d.tsv propriedade a b c "não vale"`)], 'deny'],
	['a falha do log escondida por ; true', () => [bash(`node ${LOG_JS} /dev/null/x/d.tsv propriedade a b c "não vale" ; true`)], 'deny'],
	['um argumento a menos', () => [bash(`node ${LOG_JS} d.tsv propriedade a b "não vale" ; node ${LOG_JS} d.tsv mutacao a b c "não vale"`)], 'deny'],
	['vale, mas não rodou', () => [avaliaNoLog('propriedade', 'vale'), avaliaNoLog('mutacao')], 'deny'],
	['só citada em echo', () => [bash(`echo node ${LOG_JS} decisions.tsv propriedade a b c "não vale"`), avaliaNoLog('mutacao')], 'deny'],
	['o log recusou', () => [bash(`node ${LOG_JS} decisions.tsv propriedade a b c "não vale"`, 'Exit code 1', true), avaliaNoLog('mutacao')], 'deny'],
	['resultado constructor', () => [avaliaNoLog('propriedade', 'constructor'), avaliaNoLog('mutacao', 'constructor')], 'deny'],
	['as duas no mesmo comando', () => [bash(`node ${LOG_JS} d.tsv propriedade a b c "não vale" && node ${LOG_JS} d.tsv mutacao a b c "não vale"`)], 'livre'],
]) {
	transcriptCru(editaNoRepo(), testa(), ...partes());
	espera(`portão: feat com ${nome}`, v('git commit -m "feat: x"'), esperado);
}
fs.mkdirSync(path.join(repo, 'tests'), { recursive: true });
fs.writeFileSync(path.join(repo, 'tests', 'b.test.js'), "it.skip('b', () => {});\n");
git('add', 'tests/b.test.js');
const avaliado = () => [avaliaNoLog('propriedade'), avaliaNoLog('mutacao')];
const justificaNoLog = (why = 'depende do serviço de pagamento, fora do ar') => avaliaNoLog('teste-desligado', 'justificado', { why });
transcriptCru(editaNoRepo(), testa(), ...avaliado());
const desligou = portao('git commit -m "feat: x"');
espera('portão: commit que desliga teste', desligou.veredito, 'deny');
espera('portão: motivo cita o arquivo e o marcador', String(desligou.motivo.includes("tests/b.test.js: `it.skip('b', () => {});`")), 'true');
espera('portão: motivo dá a linha do log', String(desligou.motivo.includes('teste-desligado')), 'true');
for (const [nome, partes, esperado] of [
	['com motivo', () => [justificaNoLog()], 'livre'],
	['sem motivo', () => [justificaNoLog('')], 'deny'],
	['com outro resultado', () => [avaliaNoLog('teste-desligado', 'não vale')], 'deny'],
]) {
	transcriptCru(editaNoRepo(), testa(), ...avaliado(), ...partes());
	espera(`portão: teste desligado ${nome}`, v('git commit -m "feat: x"'), esperado);
}
transcriptCru(editaNoRepo());
subagente(editaNoRepo());
espera('portão: subagente que desliga teste', v('git commit -m "feat: x"', { agent_id: '1' }), 'deny');
subagente(editaNoRepo(), justificaNoLog());
espera('portão: subagente que desliga teste, com motivo', v('git commit -m "feat: x"', { agent_id: '1' }), 'livre');
transcriptCru(editaNoRepo(), justificaNoLog());
subagente(editaNoRepo());
espera('portão: motivo do principal não vale para o subagente', v('git commit -m "feat: x"', { agent_id: '1' }), 'deny');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
git('rm', '-q', '--cached', 'tests/b.test.js');
fs.writeFileSync(path.join(repo, 'tests', 'c.test.js'), "test.only('c', () => {});\n");
transcriptCru(editaNoRepo(), testa(), ...avaliado());
espera('portão: git add do teste desligado no mesmo comando', v('git add tests/c.test.js && git commit -m "feat: x"'), 'deny');
espera('portão: git add de outro arquivo não vê o solto', v('git add a.js && git commit -m "feat: x"'), 'livre');
declara({ semLint: 'x', teste: 'npm test', focado: ['npx vitest run', 'npm test --'], risco: ['hooks'], revisao: true, semTeste: ['docs'] });
transcriptCru(editaNoRepo(), testa(), ...avaliado());
const semAceite = portao('git commit -m "feat: x"');
espera('portão: config sem aceite nem semAceite', semAceite.veredito, 'deny');
espera('portão: motivo pede o aceite no setup', String(semAceite.motivo.includes('"aceite"') && semAceite.motivo.includes('"semAceite"')), 'true');
declara({ semLint: 'x', teste: 'npm test', focado: ['npx vitest run', 'npm test --'], risco: ['hooks'], revisao: true, semTeste: ['docs'], aceite: ['features'] });
const semTesteDeAceite = portao('git commit -m "feat: x"');
espera('portão: feat sem teste de aceite', semTesteDeAceite.veredito, 'deny');
espera('portão: motivo cita os caminhos de aceite', String(semTesteDeAceite.motivo.includes('features')), 'true');
transcriptCru(editaNoRepo(), testa(), ...avaliado(), avaliaNoLog('aceite', 'não vale', { why: 'só muda texto interno de log' }));
espera('portão: feat com aceite que não vale, com motivo', v('git commit -m "feat: x"'), 'livre');
declara({ semLint: 'x', teste: 'npm test', focado: ['npx vitest run', 'npm test --'], risco: ['hooks'], revisao: true, semTeste: ['docs'], semAceite: 'x' });
fs.rmSync(path.join(repo, 'tests'), { recursive: true, force: true });
const escreveNoCommit = portao('sed -i "s/2/3/" a.js && git commit -am "feat: x"');
espera('portão: escrita e commit no mesmo comando', escreveNoCommit.veredito, 'deny');
espera('portão: só a escrita nega, sem teste desligado', String(escreveNoCommit.motivo.includes('Rode a escrita num comando e o commit em outro') && !escreveNoCommit.motivo.includes('teste desligado')), 'true');
subagente(editaNoRepo());
espera('portão: subagente com escrita e commit no mesmo comando', v('sed -i "s/2/3/" a.js && git commit -am "feat: x"', { agent_id: '1' }), 'deny');
espera('portão: subagente com commit sem escrita antes', v('git commit -am "feat: x"', { agent_id: '1' }), 'livre');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
transcriptCru(editaNoRepo(), testa());
for (const comando of ["git commit -m 'feat: aceita `x`'", "git commit -m 'fix: troca $HOME'", "git commit -m \"$(cat <<'EOF'\nfeat: aceita `x`\nEOF\n)\""]) espera(`portão: sem avaliação, ${comando}`, v(comando), 'deny');
fs.writeFileSync(path.join(base, 'velha.txt'), 'chore: velha\n');
for (const [comando, esperado] of [
	['git commit -m "$MSG"', 'deny'],
	['git commit -m "$TIPO: x"', 'deny'],
	['git commit -F nao-existe.txt', 'deny'],
	['git commit', 'deny'],
	['git commit --amend --no-edit', 'deny'],
	['timeout 60 git commit -m "chore: x"', 'deny'],
	['git commit -m "chore: x" && git commit -m "$MSG"', 'deny'],
	['git commit -m "chore: x"', 'livre'],
	['git commit -m "chore: $X"', 'livre'],
	['git commit -m "Merge $B"', 'livre'],
	['git commit -F ../velha.txt', 'livre'],
	["printf 'feat: x' > ../velha.txt && git commit -F ../velha.txt", 'deny'],
	["cat > ../velha.txt <<'EOF'\nfeat: x\nEOF\ngit commit -F ../velha.txt", 'deny'],
	["echo x > ../outra.txt && git commit -F ../velha.txt", 'livre'],
]) espera(`portão: assunto sem avaliação, ${comando}`, v(comando), esperado);
espera('portão: motivo da avaliação dá o comando do log', String(/log\.js <logfile> propriedade/.test(portao('git commit -m "feat: x"').motivo)), 'true');
for (const [nome, partes, esperado] of [
	['sem avaliar a mutação', () => [], 'deny'],
	['com a mutação avaliada', () => [avaliaNoLog('mutacao', 'rodou', { evidence: 'npx stryker -m hooks/a.js' })], 'livre'],
]) {
	transcriptCru(uso('Edit', { file_path: path.join(repo, 'hooks', 'a.js'), old_string: '1', new_string: '2' }), leitura(), testa(), avaliaNoLog('propriedade'), ...partes());
	espera(`portão: feat em risco ${nome}`, v('git commit -m "feat: x"'), esperado);
}
git('reset', '-q', 'a.js');
fs.mkdirSync(path.join(repo, 'docs'));
fs.writeFileSync(path.join(repo, 'docs', 'a.md'), 'x\n');
transcriptCru(uso('Write', { file_path: path.join(repo, 'docs', 'a.md'), content: 'x' }));
for (const [comando, esperado] of [
	['git add docs/a.md && git commit -m "docs: x"', 'livre'],
	['cd docs && git add a.md && git commit -m "docs: x"', 'livre'],
	['git add docs/a.md a.js && git commit -m "docs: x"', 'deny'],
	['git add docs/../a.js && git commit -m "docs: x"', 'deny'],
	['git add . && git commit -m "docs: x"', 'deny'],
	['git commit --pathspec-from-file=l -m "docs: x"', 'deny'],
]) espera(`portão: só docs mudou, ${comando}`, v(comando), esperado);
fs.rmSync(path.join(repo, 'docs'), { recursive: true });
git('add', 'a.js');
fs.writeFileSync(path.join(base, 'msg.txt'), '\nfix: x\n\ncorpo\n');
transcript(editaNoRepo(), testa());
for (const opcao of ['-F ../msg.txt', '--file ../msg.txt', '--file=../msg.txt']) espera(`portão: fix lido do arquivo de ${opcao}`, v(`git commit ${opcao}`), 'deny');
espera('portão: commit pelo editor, com teste verde', v('git commit'), 'livre');
transcript(uso('NotebookEdit', { notebook_path: path.join(repo, 'a.ipynb'), new_source: '1' }));
espera('portão: commit pelo editor, com NotebookEdit sem teste', v('git commit'), 'deny');
transcript(editaNoRepo(), testa());
for (const [tipo, esperado] of [['fix', 'deny'], ['feat', 'livre']]) espera(`portão: ${tipo} lido do heredoc`, v(`git commit -m "$(cat <<'EOF'\n${tipo}: x\n\ncorpo\nEOF\n)"`), esperado);
const editaRisco = () => uso('Edit', { file_path: path.join(repo, 'hooks', 'a.js'), old_string: '1', new_string: '2' });
for (const [nome, partes, esperado] of [
	['sem leitura', () => [], 'deny'],
	['com leitura', () => leitura(), 'livre'],
	['com leitura lançada sem conclusão', () => leitura('async'), 'deny'],
	['com leitura concluída por task-notification', () => leitura('notificado'), 'livre'],
	['com task-notification que chega pela fila', () => leitura('fila'), 'livre'],
	['com task-notification de outro status', () => leitura('falhou'), 'deny'],
	['com Agent em erro', () => leitura('erro'), 'deny'],
]) {
	transcript(editaRisco(), partes(), testa());
	espera(`portão: risco ${nome}`, v('git commit -m "feat: x"'), esperado);
}
transcript(editaRisco(), leitura(), editaRisco(), testa());
espera('portão: risco mudado depois da leitura não pede outra', v('git commit -m "feat: x"'), 'livre');
transcript(editaRisco());
const doRisco = portao('git commit -m "feat: x"').motivo;
espera('portão: motivo do risco cita o caminho e a leitura única', String(doRisco.includes('(hooks)') && doRisco.includes('Papel: revisao') && doRisco.includes('uma só por janela')), 'true');
transcript(editaNoRepo(), testa());
fs.renameSync(CONFIG, `${CONFIG}.fora`);
const semComando = portao('git commit -m "feat: x"');
espera('portão: projeto sem comando declarado nega e pede o setup', String(semComando.veredito === 'deny' && semComando.motivo.includes('/alicerce:setup')), 'true');
fs.renameSync(`${CONFIG}.fora`, CONFIG);
git('reset', '-q', 'a.js');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
fs.appendFileSync(path.join(repo, 'decisions.tsv'), '2026-03-01T10:00:00Z\tf\td\tw\te\tr\n');
git('add', 'decisions.tsv');
transcript();
espera('portão: commit só de log, sem mudança', v('git commit -m "chore: trilha"'), 'livre');
fs.mkdirSync(path.join(repo, '.audit'), { recursive: true });
fs.writeFileSync(path.join(repo, '.audit', 'tarefa-resume.md'), 'Fase atual: F2\n');
git('add', '.audit/tarefa-resume.md');
transcript(uso('Write', { file_path: path.join(repo, '.audit', 'tarefa-resume.md'), content: 'Fase atual: F2\n' }));
espera('portão: commit só da nota de retomada e do log, sem teste', v('git commit -m "chore: trilha"'), 'livre');
git('reset', '-q', '.audit/tarefa-resume.md');
fs.writeFileSync(path.join(repo, '.audit', 'fechamento.jsonl'), '{}\n');
git('add', '.audit/fechamento.jsonl');
transcript();
espera('portão: commit só do fechamento do turno e do log, sem teste', v('git commit -m "chore: trilha"'), 'livre');
git('reset', '-q', '.audit/fechamento.jsonl');
subagente(uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' }));
transcript();
espera('portão: commit só de log, com Edit de subagente', v('git commit -m "chore: trilha"'), 'deny');
subagente(uso('Bash', { command: 'git add b.js && git commit -m "feat: b"' }));
transcript();
espera('portão: commit de subagente conta como mudança', v('git commit -m "chore: trilha"'), 'deny');
subagente(uso('Edit', { file_path: path.join(os.tmpdir(), 'fora.js'), old_string: '1', new_string: '2' }));
transcript();
espera('portão: Edit fora do projeto não conta', v('git commit -m "chore: trilha"'), 'livre');
subagente(Object.assign(uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' }), { timestamp: '2026-03-02T00:00:00.000Z' }));
transcript();
espera('portão: Edit de subagente depois da última linha do principal conta', v('git commit -m "chore: trilha"'), 'deny');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
espera('portão: git add . leva código', v('git add . && git commit -m "chore: trilha"'), 'deny');
fs.writeFileSync(path.join(repo, 'a.js'), '3\n');
espera('portão: -a com código na árvore', v('git commit -a -m "chore: trilha"'), 'deny');
espera('portão: sem -a, a árvore não conta', v('git commit -m "chore: trilha"'), 'livre');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
transcript(editaNoRepo());
espera('portão: entrada com agent_id', v('git commit -m "feat: x"', { agent_id: 'a1', agent_type: 'general-purpose' }), 'livre');
espera('portão: transcript de subagente', v('git commit -m "feat: x"', { transcript_path: path.join(pastaSub, 'agent-1.jsonl') }), 'livre');
// S1: o subagente commita e faz merge local; push e PR são do principal.
const DO_SUBAGENTE = { agent_id: 'a1', agent_type: 'general-purpose' };
for (const c of ['git merge feat/x', 'git cherry-pick abc', 'git revert abc', 'git am x.patch']) espera(`portão: subagente livre em ${c}`, v(c, DO_SUBAGENTE), 'livre');
for (const c of ['git push origin main', 'gh pr create --fill', 'gh pr merge 12', 'origin pr create --status open', 'git commit -am "feat: x" && git push', 'timeout 60 git push']) espera(`portão: subagente nega ${c}`, v(c, DO_SUBAGENTE), 'deny');
espera('portão: push de transcript em subagents/', v('git push', { transcript_path: path.join(pastaSub, 'agent-1.jsonl') }), 'deny');
const pushDoSubagente = portao('git push', DO_SUBAGENTE).motivo;
espera('portão: motivo do push de subagente', String(pushDoSubagente.startsWith('Portão do alicerce') && pushDoSubagente.includes('agente principal') && pushDoSubagente.includes('antes-do-commit')), 'true');
espera('portão: transcript ausente', v('git commit -m "feat: x"', { transcript_path: path.join(base, 'nao-existe.jsonl') }), 'avisa');
espera('portão: sem transcript_path', v('git commit -m "feat: x"', { transcript_path: undefined }), 'avisa');
espera('portão: transcript ilegível', v('git commit -m "feat: x"', { transcript_path: base }), 'avisa');
espera('portão: entrada ilegível', v('', 'não é json'), 'avisa');
transcript(editaNoRepo(), testa(), commitAceito(), editaNoRepo());
espera('portão: mudança nova depois do commit aceito', v('git commit -m "feat: y"'), 'deny');
transcript(editaNoRepo(), testa(), commitAceito());
espera('portão: push logo depois do commit aceito', v('git push origin main'), 'livre');
function commitComErro(texto) {
	const u = uso('Bash', { command: 'git commit -m "feat: x"' });
	return [u, resultado(u.message.content[0].id, texto, true)];
}
for (const [nome, texto, esperado] of [
	['commit negado pelo portão não abre janela nova', 'PreToolUse:Bash hook error: Portão do alicerce: falta o teste', 'deny'],
	['commit negado por outro hook não abre janela nova', 'PreToolUse:Bash hook error: O log de decisões é só de acréscimo.', 'deny'],
	['commit que entrou e terminou em erro abre janela nova', 'Exit code 1\n[master abc] feat: x\nfatal: The current branch has no upstream branch', 'livre'],
]) {
	subagente(commitAceito('git add b.js && git commit -m "feat: b"'));
	transcript(commitComErro(texto), editaNoRepo());
	espera(`portão: ${nome}`, v('git push origin main'), esperado);
}
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
transcript(editaNoRepo(), uso('Bash', { command: 'git commit -m "feat: x"' }));
espera('portão: o próprio commit, ainda sem resultado, não abre janela nova', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo());
espera('portão: git -C pasta commit', v(`git -C ${repo} commit -m "feat: x"`), 'deny');
espera('portão: PowerShell', v('git commit -m "feat: x"', { tool_name: 'PowerShell' }), 'deny');
espera('portão: git add . && git commit', v('git add . && git commit -m "feat: x"'), 'deny');
espera('portão: comando com $(...)', v('git commit -m "$(cat msg.txt)"'), 'deny');
for (const c of ['git status', 'git log --oneline', 'git commit --dry-run -a', 'git merge --abort']) espera(`portão: ${c} não é publicação`, v(c), 'livre');
transcript(editaNoRepo(), testa());
const msgRuim = portao('git commit -m "arruma coisa"');
espera('portão: mensagem fora do formato', msgRuim.veredito, 'deny');
espera('portão: motivo dá o formato', String(msgRuim.motivo.includes('type(scope): subject') && !msgRuim.motivo.includes('npm test')), 'true');
espera('portão: mensagem no formato', v('git commit -m "docs(hooks): arruma coisa"'), 'livre');
espera('portão: -F com arquivo ausente não confere a mensagem', v('git commit -F msg.txt'), 'livre');
espera('portão: motivo da mensagem traz a marca do portão', String(msgRuim.motivo.startsWith('Portão do alicerce')), 'true');

// Formas de comando que os revisores acharam.
const posix = (p) => `/${p[0].toLowerCase()}${p.slice(2).replace(/\\/g, '/')}`;
git('reset', '-q', '--hard');
fs.writeFileSync(path.join(repo, 'a.js'), '2\n');
git('add', 'a.js');
transcript();
espera('portão: comentário com apóstrofo não esconde o commit', v('git status # what\'s staged\ngit commit -m "feat: x"'), 'deny');
espera('portão: commit atrás de timeout lê o índice', v('timeout 60 git commit -m "arruma coisa"'), 'deny');
if (process.platform === 'win32') {
	espera('portão: git -C /c/... nega como C:/...', `${v(`git -C ${posix(repo)} commit -m "feat: x"`)} ${v(`git -C ${repo.replace(/\\/g, '/')} commit -m "feat: x"`)}`, 'deny deny');
}
espera('portão: apóstrofo escapado não esconde o commit', v("echo it\\'s; git commit -m \"feat: x\""), 'deny');
espera('portão: continuação de linha antes do commit', v('git status \\\n&& git commit -m "feat: x"'), 'deny');
git('reset', '-q', '--hard');
transcript(editaNoRepo(), testa());
fs.writeFileSync(path.join(repo, 'a.js'), '2\n');
espera('portão: dois -m com teste', v('git commit -a -m "feat: x" -m "corpo"'), 'livre');
espera('portão: here-string do PowerShell com teste', v("git commit -a -m @'\nfeat: x\n\nObjetivo: y\n'@", { tool_name: 'PowerShell' }), 'livre');
transcript(editaNoRepo());
espera('portão: rg citando git push não é publicação', v('rg -n "git push" docs'), 'livre');
git('reset', '-q', '--hard');
transcript();
espera('portão: sed -i antes do commit -a leva código', v('sed -i s/1/2/ a.js && git commit -am "fix: x"'), 'deny');
fs.appendFileSync(path.join(repo, 'decisions.tsv'), '2026-03-01T10:00:00Z\tf\td\tw\te\tr\n');
git('add', 'decisions.tsv');
espera('portão: commit só de trilha com a mensagem por heredoc', v("git add decisions.tsv && git commit -F - <<'EOF'\nchore: trilha\n\nObjetivo: x\nEOF"), 'livre');
if (process.platform === 'win32') {
	transcript(uso('Edit', { file_path: posix(path.join(repo, 'a.js')), old_string: '1', new_string: '2' }));
	espera('portão: Edit com caminho /c/... conta como mudança', v('git commit -m "chore: trilha"'), 'deny');
}
const wt = path.join(base, 'wt');
git('worktree', 'add', '-q', wt, '-b', 'wt');
fs.writeFileSync(path.join(wt, 'a.js'), '2\n');
transcript(uso('Edit', { file_path: path.join(wt, 'a.js'), old_string: '1', new_string: '2' }));
espera('portão: Edit em outra worktree conta como mudança', v('git commit -m "chore: trilha"'), 'deny');
espera('portão: cd para a worktree e commit -a', v(`cd ../wt && git commit -am "feat: x"`), 'deny');
transcript();
espera('portão: cd para a worktree, a árvore de lá decide', v(`cd ${wt.replace(/\\/g, '/')} && git commit -am "feat: x"`), 'deny');
espera('portão: sem cd, a árvore daqui decide', v('git commit -am "chore: trilha"'), 'livre');
transcript(uso('Edit', { file_path: path.join(wt, 'a.js'), old_string: '1', new_string: '2' }), testa({ cwd: wt }));
espera('portão: teste e commit na mesma worktree', v('cd ../wt && git commit -am "feat: x"'), 'livre');
git('worktree', 'remove', '--force', wt);
git('worktree', 'add', '-q', wt, '-b', 'wt2');
for (const [nome, partes, comando, esperado] of [
	['verde só na outra worktree', () => [editaNoRepo(), testa({ cwd: wt })], 'git commit -m "feat: x"', 'deny'],
	['verde aqui e vermelho na outra', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt, saida: 'Exit code 1', erro: true })], 'git commit -m "feat: x"', 'livre'],
	['verde aqui e commit na outra', () => [editaNoRepo(), testa({ cwd: repo })], 'cd ../wt && git commit -m "feat: x"', 'deny'],
	['verde na outra e commit na outra', () => [editaNoRepo(), testa({ cwd: wt })], 'cd ../wt && git commit -m "feat: x"', 'livre'],
	['verde nas duas e push em cada uma', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'git push && cd ../wt && git push', 'deny'],
	['verde aqui, commit aqui e push na outra', () => [editaNoRepo(), testa({ cwd: repo })], 'git commit -m "feat: x" && git -C ../wt push', 'deny'],
	['verde aqui, commit na outra dentro de bash -c', () => [editaNoRepo(), testa({ cwd: repo })], 'git commit -m "feat: x" && bash -c "cd ../wt && git commit -m \'feat: y\'"', 'deny'],
	['só push, sem mudança, nas duas', () => [], 'git push && git -C ../wt push', 'deny'],
	['verde aqui e duas publicações na mesma worktree', () => [editaNoRepo(), testa({ cwd: repo })], 'git commit -m "feat: x" && git -C . push', 'livre'],
	['cd dentro de subshell entre duas publicações daqui', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'git commit -m "feat: x" && (cd ../wt && npm test) && git push', 'livre'],
	['push na outra dentro de subshell e commit aqui', () => [editaNoRepo(), testa({ cwd: wt })], '(cd ../wt && git push) && git commit -am "feat: x"', 'deny'],
	['dois subshells seguidos, push no segundo', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'git commit -m "feat: x"; (cd ../wt); (git push)', 'livre'],
	['subshell dentro de subshell', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], '(cd ../wt; (cd ..); git push); git push', 'deny'],
	['cd - de volta antes do push', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'git commit -m "feat: x" && cd ../wt && npm test && cd - && git push', 'livre'],
	['commit na outra, cd - e commit aqui', () => [editaNoRepo(), testa({ cwd: wt })], 'cd ../wt && git commit -m "feat: x"; cd - && git commit -am "feat: y"', 'deny'],
	['push numa substituição e cd depois', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'git commit -m "feat: x"; echo "$(git push 2>&1)"; cd ../wt; ls', 'livre'],
	['push na outra numa substituição e push aqui', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt })], 'cd ../wt && echo "$(git push)"; cd ../repo; git push', 'deny'],
	['verde aqui e cherry-pick na outra por cd', () => [editaNoRepo(), testa({ cwd: repo })], 'cd ../wt && git cherry-pick abc', 'deny'],
	['verde aqui e cherry-pick na outra por -C', () => [editaNoRepo(), testa({ cwd: repo })], 'git -C ../wt cherry-pick abc', 'deny'],
	['verde na outra e cherry-pick na outra', () => [editaNoRepo(), testa({ cwd: wt })], 'git -C ../wt cherry-pick abc', 'livre'],
	['verde aqui e commit em pasta montada por variável', () => [editaNoRepo(), testa({ cwd: repo })], 'cd "$PASTA" && git commit -m "feat: x"', 'deny'],
	['verde aqui e cherry-pick em pasta que não existe', () => [editaNoRepo(), testa({ cwd: repo })], 'git -C ../nada cherry-pick abc', 'deny'],
	['fix com vermelho na outra e verde aqui', () => [testa({ cwd: wt, saida: 'Exit code 1', erro: true }), editaNoRepo(), testa({ cwd: repo })], 'git commit -m "fix: x"', 'livre'],
	['fix com verde aqui e vermelho só depois, na outra', () => [editaNoRepo(), testa({ cwd: repo }), testa({ cwd: wt, saida: 'Exit code 1', erro: true })], 'git commit -m "fix: x"', 'deny'],
]) {
	transcript(...partes());
	espera(`portão: ${nome}`, v(comando), esperado);
}
git('worktree', 'remove', '--force', wt);
fs.mkdirSync(path.join(repo, 'hooks'));
fs.mkdirSync(path.join(repo, 'src'));
fs.writeFileSync(path.join(repo, 'hooks', 'r.js'), 'const regra = 1;\nmodule.exports = regra;\n');
transcript(editaNoRepo(), testa());
for (const [nome, comando, esperado] of [
	['git add de arquivo de risco novo no mesmo comando', 'git add hooks/r.js && git commit -m "feat: x"', 'deny'],
	['o mesmo, a partir de uma subpasta', 'cd src && git add ../hooks/r.js && git commit -m "feat: x"', 'deny'],
	['git add de arquivo de risco novo e commit -a', 'git add hooks/r.js && git commit -am "feat: x"', 'deny'],
	['arquivo de risco novo fora do commit', 'git commit -m "feat: x"', 'livre'],
]) espera(`portão: ${nome}`, v(comando), esperado);
git('add', 'hooks');
git('commit', '-q', '-m', 'chore: regra');
fs.appendFileSync(path.join(repo, 'hooks', 'r.js'), '// 2\n');
espera('portão: git add de arquivo de risco mudado pelo shell', v('git add hooks/r.js && git commit -m "feat: x"'), 'deny');
espera('portão: pathspec de risco no commit', v('git commit -m "feat: x" -- hooks/r.js'), 'deny');
git('reset', '-q', '--hard');
fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
git('mv', 'hooks/r.js', 'src/r.js');
espera('portão: arquivo tirado do caminho de risco por git mv', v('git commit -m "feat: x"'), 'deny');
git('reset', '-q', '--hard', 'HEAD~1');
const outro = path.join(base, 'outro');
fs.mkdirSync(path.join(outro, '.claude'), { recursive: true });
spawnSync('git', ['init', '-q'], { cwd: outro });
fs.writeFileSync(path.join(outro, '.claude', 'alicerce.json'), '{"semLint":"x","teste":"make test","semAceite":"x"}');
const editaNoOutro = () => uso('Edit', { file_path: path.join(outro, 'x.js'), old_string: '1', new_string: '2' });
const commitNoOutro = `cd ${outro.replace(/\\/g, '/')} && git commit -m "feat: x"`;
for (const [nome, partes, esperado] of [
	['sem teste', () => [editaNoOutro()], 'deny'],
	['com o teste desta sessão', () => [editaNoOutro(), testa({ cwd: repo })], 'deny'],
	['com o teste dele, na raiz dele', () => [editaNoOutro(), testa({ comando: 'make test', cwd: outro })], 'livre'],
]) {
	transcript(...partes());
	espera(`portão: commit em outro repositório ${nome}`, v(commitNoOutro), esperado);
}
const dentro = path.join(repo, 'wts', 'b');
git('worktree', 'add', '-q', dentro, '-b', 'dentro');
transcript(uso('Edit', { file_path: path.join(dentro, 'hooks', 'a.js'), old_string: '1', new_string: '2' }), testa());
espera('portão: risco em worktree dentro do repositório', v('git commit -m "feat: x"'), 'deny');
git('worktree', 'remove', '--force', dentro);
transcript(uso('Bash', { command: 'git constructor -x' }));
espera('portão: comando antigo que derrubava o parser', v('git commit -m "chore: trilha"'), 'livre');
espera('portão: git constructor -x', v('git constructor -x'), 'livre');
espera('portão: entrada null', v('', 'null'), 'avisa');
espera('portão: entrada que é número', v('', '5'), 'avisa');

// Modelo da janela: W1 a W5 no hook.
const edita = (arquivo, erro) => {
	const u = uso('Edit', { file_path: path.join(repo, arquivo), old_string: '1', new_string: '2' });
	return [u, resultado(u.message.content[0].id, erro ? 'String to replace not found in file.' : 'ok', erro)];
};
function completo(comando, extra = {}) {
	const r = spawnSync('node', [PORTAO], { input: JSON.stringify({ session_id: 's', transcript_path: tr, cwd: repo, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando }, ...extra }), encoding: 'utf8' });
	const o = r.stdout.trim() ? JSON.parse(r.stdout) : {};
	return `${o.hookSpecificOutput?.permissionDecision || 'livre'}${o.systemMessage ? ' com aviso' : ''}`;
}
git('reset', '-q', '--hard');
fs.writeFileSync(path.join(repo, 'b.js'), '1\n');
git('add', 'b.js');
git('commit', '-q', '-m', 'chore: b');
fs.writeFileSync(path.join(repo, 'b.js'), '2\n');
git('add', 'b.js');
transcript(edita('a.js'), edita('b.js'), testa(), bash('git commit -m "test: repro" -- a.js', '[master abc] test: repro'));
espera('portão: teste, commit de a.js, depois commit de b.js', v('git commit -m "feat: y"'), 'livre');
transcript(edita('a.js'), testa(), bash('git add decisions.tsv && git commit -m "chore: trilha"', '[master abc] chore: trilha'));
espera('portão: teste, commit da trilha, depois commit do código', v('git commit -m "feat: x"'), 'livre');
transcript(edita('a.js'), testa(), bash('rg -n "git push" docs', 'docs/x.md:1:git push'));
espera('portão: rg citando git push não consome o teste', v('git commit -m "feat: x"'), 'livre');
transcript(testa(), edita('a.js'));
espera('portão: teste antes da primeira mudança não vale', v('git commit -m "feat: x"'), 'deny');
const comoSubagente = (lancado, ...partes) => {
	subagente(...partes);
	fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), JSON.stringify({ agentType: 'general-purpose', toolUseId: lancado[0].message.content[0].id }));
};
const entrega = (message, { model, effort }) => {
	const e = uso('SubagentHandback', { message });
	return { ...e, ...(effort && { effort }), message: { ...e.message, model } };
};
for (const [nome, rodou, esperado] of [
	['opus e high', { model: 'claude-opus-5-5', effort: 'high' }, 'livre'],
	['opus e max', { model: 'claude-opus-5-5', effort: 'max' }, 'livre'],
	['sonnet', { model: 'claude-sonnet-5-5' }, 'deny'],
]) {
	const antes = editaRisco();
	const chamou = uso('Agent', { subagent_type: 'general-purpose', prompt: 'Papel: revisao\nleia o diff', model: 'opus' });
	comoSubagente([chamou], entrega('Gravidade: nenhuma', rodou));
	transcript(antes, chamou, resultado(chamou.message.content[0].id, 'fim'), testa());
	espera(`portão: a leitura conta pelo que rodou, ${nome}`, v('git commit -m "feat: x"'), esperado);
}
for (const [papel, esperado] of [['revisao', 'livre'], ['desenho', 'deny']]) {
	const lancado = leitura('sincrono', `Papel: ${papel}\nx`);
	const antes = [...edita('a.js'), ...testa()];
	comoSubagente(lancado, bash('git init -q /tmp/r && git -C /tmp/r commit --allow-empty -m "test: sonda"', '[master abc] test: sonda'));
	transcript(antes, lancado);
	espera(`portão: commit de um subagente com Papel: ${papel}, depois do teste`, v('git commit -m "feat: x"'), esperado);
}
subagente(edita('a.js'), testa());
transcript();
espera('portão: teste verde rodado pelo subagente conta', v('git commit -am "feat: x"'), 'livre');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
transcript(edita('a.js'), testa(), bash('git commit -am "feat: a" && git push', 'Exit code 128\n[master abc] feat: a\nfatal: The current branch has no upstream branch', true), edita('b.js'));
espera('portão: commit && push com erro no push abre janela nova', v('git commit -am "feat: b"'), 'deny');
transcript(edita('a.js'), testa(), bash('git commit -am "feat: x"', '[master abc] feat: x'), edita('b.js'));
espera('portão: push depois do commit aceito, com Edit sem commit', v('git push origin main'), 'livre');
git('reset', '-q', '--hard');
fs.appendFileSync(path.join(repo, 'decisions.tsv'), '2026-03-01T10:00:00Z\tf\td\tw\te\tr\n');
git('add', 'decisions.tsv');
transcript(edita('a.js', true));
espera('portão: Edit que falhou não conta como mudança', v('git commit -m "chore: trilha"'), 'livre');
transcript();
espera('portão: -C para pasta que não existe', v('git -C nao-existe commit -m "chore: trilha"'), 'deny');
subagente(bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b'));
transcript();
espera('portão: commit de subagente pede teste no push', v('git push origin main'), 'deny');
espera('portão: commit de subagente pede teste no origin pr create', v('origin pr create --status open'), 'deny');
espera('portão: commit de subagente pede teste no gh pr -R create', v('gh pr -R o/r create --fill'), 'deny');
transcript(testa());
espera('portão: commit de subagente e teste depois, push', v('git push origin main'), 'livre');
subagente(bash('git add b.js && git commit -m "feat: b"', 'fatal: pathspec b.js did not match', true));
transcript();
espera('portão: commit de subagente com erro não conta', v('git push origin main'), 'livre');
subagente(bash('timeout 60 git commit -am "feat: b"', '[master abc] feat: b'));
transcript();
espera('portão: commit de subagente só pelo texto bruto não conta', v('git push origin main'), 'livre');
// Com commit de subagente na janela, o push pede teste: o leitor que executa comando e o programa desconhecido caem no texto bruto.
subagente(bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b'));
transcript();
for (const c of [`awk 'BEGIN{system("git push")}'`, 'sed -n 1e\\ git\\ push x', 'rg --pre ./x "git push"', 'xargs -a f git push', 'ssh h git push', 'npx foo "git push"']) espera(`portão: ${c} com commit de subagente, sem teste`, v(c), 'deny');
espera('portão: rg -n citando git push continua livre', v('rg -n "git push" docs'), 'livre');
const commitAntes = bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b');
const desconhecido = bash('npx foo "git push"');
const edicaoDepois = edita('a.js');
subagente(commitAntes);
transcript(desconhecido, edicaoDepois);
espera('portão: programa desconhecido citando git push não abre janela nova', v('git push origin main'), 'deny');
transcript(desconhecido, edicaoDepois, testa());
espera('portão: programa desconhecido citando git push, com teste depois', v('git push origin main'), 'livre');
subagente(bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b'));
fs.mkdirSync(path.join(pastaSub, 'agent-2.jsonl'));
transcript();
espera('portão: transcript de subagente ilegível nega e avisa', completo('git push origin main'), 'deny com aviso');
fs.rmSync(path.join(pastaSub, 'agent-1.jsonl'));
espera('portão: só o ilegível também conta como mudança', completo('git push origin main'), 'deny com aviso');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
fs.mkdirSync(path.join(base, 'sessao'));
fs.writeFileSync(pastaSub, 'não é pasta');
espera('portão: pasta de subagentes ilegível nega e avisa', completo('git push origin main'), 'deny com aviso');
fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
espera('portão: sem pasta de subagentes, sem aviso', completo('git push origin main'), 'livre');

const casa = path.join(base, 'conteudo');
fs.mkdirSync(path.join(casa, '.claude'), { recursive: true });
const naCasa = (...args) => spawnSync('git', args, { cwd: casa, encoding: 'utf8' });
const grava = (arquivo, texto, pasta = casa) => {
	fs.mkdirSync(path.dirname(path.join(pasta, arquivo)), { recursive: true });
	fs.writeFileSync(path.join(pasta, arquivo), texto);
};
naCasa('init', '-q', '-b', 'main');
naCasa('config', 'user.email', 't@t');
naCasa('config', 'user.name', 't');
naCasa('config', 'core.autocrlf', 'false');
const PROVA_DA_CASA = { semLint: 'x', teste: 'npm test', focado: 'npx vitest run', semTeste: ['docs'], semAceite: 'x' };
grava('.claude/alicerce.json', JSON.stringify(PROVA_DA_CASA));
grava('a.js', '1\n');
grava('.gitignore', 'ignorado\n');
naCasa('add', '.');
naCasa('commit', '-q', '-m', 'chore: base');
const CONFIG_DA_CASA = fs.readFileSync(path.join(casa, '.git', 'config'), 'utf8');
const MARCO = naCasa('rev-parse', 'HEAD').stdout.trim();
const galho = path.join(base, 'galho');
let sessoes = 0;
function recomeca() {
	for (const w of [galho, path.join(casa, '.claude', 'worktrees', 'w')]) if (fs.existsSync(w)) naCasa('worktree', 'remove', '--force', w);
	naCasa('checkout', '-q', '-f', '-B', 'main', MARCO);
	naCasa('clean', '-q', '-ffdx');
	naCasa('branch', '-D', 'galho');
	fs.writeFileSync(path.join(casa, '.git', 'config'), CONFIG_DA_CASA);
	fs.rmSync(path.join(casa, '.git', 'alicerce'), { recursive: true, force: true });
	novaSessao();
}
let linhasDaSessao;
let transcriptDaSessao;
function novaSessao() {
	transcriptDaSessao = path.join(base, `conteudo-${++sessoes}.jsonl`);
	linhasDaSessao = [];
	anota(usuario('oi'), avaliaNoLog('propriedade'));
}
function anota(...partes) {
	linhasDaSessao.push(...partes.flat());
	fs.writeFileSync(transcriptDaSessao, linhasDaSessao.map((l) => JSON.stringify(l)).join('\n') + '\n');
}
const chama = (comando, { id = 'toolu_x', cwd = casa, transcript_path = transcriptDaSessao, ...resto } = {}) => portao(comando, { cwd, transcript_path, tool_use_id: id, ...resto });
// A suíte como o Claude Code a roda: o hook antes, e o resultado no transcript depois.
function suite({ passou = true, cwd = casa, durante, comando = 'npm test', noFundo = false } = {}) {
	const partes = testa({ comando, cwd, ...(passou ? (noFundo ? PASSOU_NO_FUNDO : {}) : noFundo ? FALHOU_NO_FUNDO : { saida: 'Exit code 1\n1 falha', erro: true }) });
	const id = partes[0].message.content[0].id;
	anota(partes[0]);
	chama(comando, { id, cwd });
	durante?.();
	anota(partes.slice(1).map((l) => ({ ...l, timestamp: ts() })));
	return id;
}
const editaNaCasa = (arquivo, texto, pasta = casa) => {
	grava(arquivo, texto, pasta);
	const u = uso('Edit', { file_path: path.join(pasta, arquivo), old_string: '1', new_string: '2' });
	anota(u, resultado(u.message.content[0].id, 'ok'));
};
const COMMITA = 'git commit -am "feat: x"';
// O git anterior ao 2.38 não calcula o merge de branches que divergiram.
const MERGE_TREE_GRAVA = naCasa('merge-tree', '--write-tree', 'HEAD', 'HEAD').status === 0;
const aninhada = path.join(casa, '.claude', 'worktrees', 'w');
const novoNoGalho = () => {
	naWorktree();
	grava('b.js', 'x\n', galho);
	commitaEm(galho, 'feat: b');
};
function headNaoTestado() {
	grava('a.js', 'ruim\n');
	commitaEm(casa, 'chore: ruim');
	naWorktree();
	grava('a.js', '2\n', galho);
	suite({ cwd: galho });
	commitaEm(galho, 'chore: b');
	commitDoSubagente();
}
function repositorioAninhado() {
	const solto = path.join(casa, 'solto [1]');
	grava('solto [1]/x.js', '1\n');
	for (const args of [['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']]) spawnSync('git', args, { cwd: solto });
	commitaEm(solto, 'chore: x');
	grava('solto [1]/x.js', '2\n');
}
const espera1s = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100);
// O relógio do Node e o do disco divergem em até 1 ms: a hora do arquivo gravado é fixada, não lida.
const gravadoEm = (arquivo, ms) => fs.utimesSync(path.join(casa, arquivo), ms / 1000, ms / 1000);
function suiteDeAgora(durante) {
	const guardado = relogio;
	relogio = Date.now() - 2000;
	const [chamada, fim] = testa({ cwd: casa });
	anota(chamada);
	chama('npm test', { id: chamada.message.content[0].id });
	durante();
	const agora = Date.now();
	anota({ ...fim, timestamp: new Date(agora).toISOString() });
	relogio = guardado;
	return agora;
}
const naWorktree = () => naCasa('worktree', 'add', '-q', '-b', 'galho', galho);
const commitaEm = (pasta, mensagem) => {
	spawnSync('git', ['add', '-A'], { cwd: pasta });
	return spawnSync('git', ['commit', '-q', '-m', mensagem], { cwd: pasta, encoding: 'utf8' });
};
function suiteDoSubagente(transcriptDoHook) {
	const partes = testa({ cwd: casa });
	const pasta = path.join(transcriptDaSessao.replace(/\.jsonl$/, ''), 'subagents');
	fs.mkdirSync(pasta, { recursive: true });
	chama('npm test', { id: partes[0].message.content[0].id, transcript_path: transcriptDoHook(transcriptDaSessao), agent_id: 'a9' });
	fs.writeFileSync(path.join(pasta, 'agent-9.jsonl'), partes.map((l) => JSON.stringify(l)).join('\n') + '\n');
}
function commitDoSubagente() {
	const pasta = path.join(transcriptDaSessao.replace(/\.jsonl$/, ''), 'subagents');
	fs.mkdirSync(pasta, { recursive: true });
	fs.writeFileSync(path.join(pasta, 'agent-1.jsonl'), bash('git add a.js && git commit -m "chore: b"', '[x] chore: b').map((l) => JSON.stringify(l)).join('\n') + '\n');
}
for (const [nome, prepara, comando, esperado, extra] of [
	['verde e nada mudou', () => { editaNaCasa('a.js', '2\n'); suite(); }, COMMITA, 'livre'],
	['verde em segundo plano e nada mudou', () => { editaNaCasa('a.js', '2\n'); suite({ noFundo: true }); }, COMMITA, 'livre'],
	['verde de outra sessão com o mesmo conteúdo', () => { editaNaCasa('a.js', '2\n'); suite(); novaSessao(); }, COMMITA, 'livre'],
	['verde de outra sessão com o conteúdo diferente', () => { editaNaCasa('a.js', '2\n'); suite(); novaSessao(); grava('a.js', '3\n'); }, COMMITA, 'deny'],
	['vermelho de outra sessão com o mesmo conteúdo', () => { editaNaCasa('a.js', '2\n'); suite({ passou: false }); novaSessao(); }, COMMITA, 'deny'],
	['verde sem resultado ainda', () => { editaNaCasa('a.js', '2\n'); const partes = testa(); anota(partes[0]); chama('npm test', { id: partes[0].message.content[0].id }); }, COMMITA, 'deny'],
	['edição desfeita depois do verde', () => { editaNaCasa('a.js', '2\n'); suite(); editaNaCasa('a.js', '3\n'); editaNaCasa('a.js', '2\n'); }, COMMITA, 'livre'],
	['edição de shell depois do verde', () => { editaNaCasa('a.js', '2\n'); suite(); grava('a.js', '3\n'); }, COMMITA, 'deny'],
	['edição durante a suíte', () => { editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('a.js', '3\n') }); }, COMMITA, 'deny'],
	['arquivo criado durante a suíte e retirado depois', () => { editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('b.test.js', 'x\n') }); fs.rmSync(path.join(casa, 'b.test.js')); }, COMMITA, 'deny'],
	['arquivo apagado depois do verde', () => { grava('b.js', '1\n'); naCasa('add', '.'); editaNaCasa('a.js', '2\n'); suite(); naCasa('rm', '-q', '-f', 'b.js'); }, COMMITA, 'deny'],
	['novo sem rastreio, fora do commit', () => { editaNaCasa('a.js', '2\n'); suite(); grava('rascunho.txt', 'x\n'); }, COMMITA, 'livre'],
	['novo no índice depois do verde', () => { editaNaCasa('a.js', '2\n'); suite(); grava('b.js', 'x\n'); naCasa('add', 'b.js'); }, COMMITA, 'deny'],
	['novo que o próprio comando adiciona', () => { editaNaCasa('a.js', '2\n'); suite(); grava('b.js', 'x\n'); }, 'git add b.js && git commit -m "feat: x"', 'deny'],
	['novo que o comando adiciona por curinga', () => { editaNaCasa('a.js', '2\n'); suite(); grava('b.js', 'x\n'); }, 'git add *.js && git commit -m "feat: x"', 'deny'],
	['novo sem rastreio, com outro arquivo no git add', () => { editaNaCasa('a.js', '2\n'); suite(); grava('rascunho.txt', 'x\n'); }, 'git add a.js && git commit -m "feat: x"', 'livre'],
	['documentação e log depois do verde', () => { editaNaCasa('a.js', '2\n'); suite(); grava('docs/a.md', 'x\n'); grava('decisions.tsv', 'x\n'); naCasa('add', '.'); }, COMMITA, 'livre'],
	['arquivo ignorado não conta', () => { editaNaCasa('a.js', '2\n'); suite(); grava('ignorado', 'x\n'); }, COMMITA, 'livre'],
	['verde e depois vermelho no mesmo conteúdo', () => { editaNaCasa('a.js', '2\n'); suite(); suite({ passou: false }); }, COMMITA, 'deny'],
	['vermelho e depois verde no mesmo conteúdo', () => { editaNaCasa('a.js', '2\n'); suite({ passou: false }); suite(); }, COMMITA, 'livre'],
	['dois commits seguidos com um verde', () => { editaNaCasa('a.js', '2\n'); suite(); naCasa('commit', '-qam', 'feat: x'); anota(commitAceito(COMMITA)); grava('docs/a.md', 'x\n'); naCasa('add', '.'); }, 'git commit -m "feat: y"', 'livre'],
	['comando de teste trocado na configuração', () => { editaNaCasa('a.js', '2\n'); suite(); grava('.claude/alicerce.json', JSON.stringify({ ...PROVA_DA_CASA, teste: 'npm run outro' })); }, COMMITA, 'deny'],
	['suíte com pipe não grava prova', () => { editaNaCasa('a.js', '2\n'); suite({ comando: 'npm test | tail' }); }, COMMITA, 'deny'],
	['escrita no mesmo comando do commit, só com verde de outra sessão', () => { editaNaCasa('a.js', '2\n'); suite(); novaSessao(); }, 'sed -i s/2/3/ a.js && git commit -am "feat: x"', 'deny'],
	['commit de subagente do conteúdo já testado, push', () => { editaNaCasa('a.js', '2\n'); suite(); naCasa('commit', '-qam', 'chore: b'); commitDoSubagente(); }, 'git push origin main', 'livre'],
	['commit de subagente com conteúdo novo, push', () => { editaNaCasa('a.js', '2\n'); suite(); grava('a.js', '3\n'); naCasa('commit', '-qam', 'chore: b'); commitDoSubagente(); }, 'git push origin main', 'deny'],
	['suíte na worktree e merge dela na main', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge --no-ff galho -m "Merge galho"', 'livre'],
	['merge e push no mesmo comando', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge galho && git push', 'livre'],
	['merge que junta código novo da main', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); grava('c.js', 'x\n'); commitaEm(casa, 'feat: c'); commitDoSubagente(); }, 'git merge galho', 'deny'],
	['merge que só junta documentação da main', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); grava('docs/c.md', 'x\n'); commitaEm(casa, 'docs: c'); commitDoSubagente(); }, 'git merge galho', MERGE_TREE_GRAVA ? 'livre' : 'deny'],
	['merge que escolhe um lado', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge -s ours galho', 'deny'],
	['troca de branch no mesmo comando do merge', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git checkout main && git merge galho', 'deny'],
	['merge já feito, push com o conteúdo testado na worktree', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); naCasa('merge', '-q', 'galho'); commitDoSubagente(); }, 'git push origin main', 'livre'],
	['fix com vermelho focado na worktree e commit nela', () => { naWorktree(); anota(testa({ comando: 'npx vitest run a.test.js', cwd: galho, saida: 'Exit code 1\nx', erro: true })); editaNaCasa('a.js', '2\n', galho); anota(testa({ comando: 'npx vitest run a.test.js', cwd: galho })); suite({ cwd: galho }); }, 'git commit -am "fix: x"', 'livre', () => ({ cwd: galho })],
	['fix verde, vermelho sem a correção e correção refeita', () => { editaNaCasa('a.js', '2\n'); suite(); editaNaCasa('a.js', '1\n'); suite({ passou: false }); editaNaCasa('a.js', '2\n'); }, 'git commit -am "fix: x"', 'livre'],
	['fix sem vermelho', () => { editaNaCasa('a.js', '2\n'); suite(); }, 'git commit -am "fix: x"', 'deny'],
	['suíte do subagente, hook com o transcript do principal', () => { grava('a.js', '2\n'); suiteDoSubagente((principal) => principal); naCasa('commit', '-qam', 'chore: b'); novaSessao(); grava('c.txt', ''); }, 'git commit --allow-empty -am "feat: x"', 'livre'],
	['suíte do subagente, hook com o transcript dele', () => { grava('a.js', '2\n'); suiteDoSubagente((principal) => path.join(principal.replace(/\.jsonl$/, ''), 'subagents', 'agent-9.jsonl')); novaSessao(); }, COMMITA, 'livre'],
	['transcript da outra sessão apagado', () => { editaNaCasa('a.js', '2\n'); suite(); const velho = transcriptDaSessao; novaSessao(); fs.rmSync(velho); }, COMMITA, 'deny'],
	['segunda rodada ainda sem resultado não esconde o verde', () => { editaNaCasa('a.js', '2\n'); suite(); novaSessao(); const partes = testa(); anota(partes[0]); chama('npm test', { id: partes[0].message.content[0].id }); }, COMMITA, 'livre'],
	['verde aqui e vermelho depois em outra worktree, mesmo conteúdo', () => { naWorktree(); grava('a.js', '2\n', galho); editaNaCasa('a.js', '2\n'); suite(); suite({ passou: false, cwd: galho }); novaSessao(); }, COMMITA, 'livre'],
	['vermelho aqui e verde depois em outra worktree, mesmo conteúdo', () => { naWorktree(); grava('a.js', '2\n', galho); editaNaCasa('a.js', '2\n'); suite({ passou: false }); suite({ cwd: galho }); novaSessao(); }, COMMITA, 'deny'],
	['fix provado numa worktree, commit do mesmo conteúdo em outra', () => { naWorktree(); anota(testa({ comando: 'npx vitest run a.test.js', cwd: galho, saida: 'Exit code 1\nx', erro: true })); editaNaCasa('a.js', '2\n', galho); anota(testa({ comando: 'npx vitest run a.test.js', cwd: galho })); suite({ cwd: galho }); grava('a.js', '2\n'); }, 'git commit -am "fix: x"', 'livre'],
	['merge sem ref', () => { editaNaCasa('a.js', '2\n'); suite(); naCasa('commit', '-qam', 'chore: b'); commitDoSubagente(); }, 'git merge', 'deny'],
	['merge de código não testado sobre conteúdo testado', () => { suite(); naWorktree(); grava('a.js', '2\n', galho); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge galho', 'deny'],
	['árvore da prova já apagada pelo git', () => { editaNaCasa('a.js', '2\n'); const id = suite(); const f = path.join(casa, '.git', 'alicerce', 'provas', id + '.json'); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), arvore: 'a'.repeat(40) })); novaSessao(); }, COMMITA, 'deny'],
	['suíte fora da raiz não grava prova', () => { grava('sub/a.txt', 'x\n'); editaNaCasa('a.js', '2\n'); suite({ cwd: path.join(casa, 'sub') }); novaSessao(); }, COMMITA, 'deny'],
	['comando trocado numa configuração que o git ignora', () => { grava('.gitignore', '.claude\n'); naCasa('rm', '-q', '--cached', '.claude/alicerce.json'); editaNaCasa('a.js', '2\n'); suite(); novaSessao(); grava('.claude/alicerce.json', JSON.stringify({ ...PROVA_DA_CASA, teste: 'npm run outro' })); }, COMMITA, 'deny'],
	['pasta de provas ilegível não libera', () => { fs.mkdirSync(path.join(casa, '.git', 'alicerce')); fs.writeFileSync(path.join(casa, '.git', 'alicerce', 'provas'), 'x'); editaNaCasa('a.js', '2\n'); }, COMMITA, 'deny'],
	['cherry-pick de commit não testado de subagente', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git cherry-pick galho', 'deny'],
	['revert depois de commit de subagente', () => { suite(); naCasa('commit', '-q', '--allow-empty', '-m', 'chore: b'); commitDoSubagente(); }, 'git revert --no-edit HEAD', 'deny'],
	['am depois de commit de subagente', () => { suite(); commitDoSubagente(); }, 'git am p.patch', 'deny'],
	['push de outra branch não testada', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push origin galho', 'deny'],
	['push de outra branch para a main', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push origin galho:main', 'deny'],
	['push de todas as branches', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push --all origin', 'deny'],
	['push do HEAD pelo nome', () => { suite(); commitDoSubagente(); }, 'git push -u origin HEAD', 'livre'],
	['push da branch atual por refspec', () => { suite(); commitDoSubagente(); }, 'git push origin main:main', 'livre'],
	['PR da branch atual', () => { suite(); commitDoSubagente(); }, 'gh pr create --fill --base main', 'livre'],
	['PR de outra branch', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'gh pr create --fill --head galho', 'deny'],
	['merge do PR da branch atual', () => { suite(); commitDoSubagente(); }, 'gh pr merge --squash --delete-branch', 'livre'],
	['merge de PR por número', () => { suite(); commitDoSubagente(); }, 'gh pr merge 12 --squash', 'deny'],
	['merge de PR por branch', () => { suite(); commitDoSubagente(); }, 'gh pr merge --squash galho', 'deny'],
	['push com arquivo testado e esquecido fora do commit', () => { grava('a.js', '2\n'); grava('b.js', 'x\n'); suite(); naCasa('commit', '-qam', 'chore: b'); commitDoSubagente(); }, 'git push origin main', 'deny'],
	['push do HEAD testado com a árvore editada depois', () => { grava('a.js', '2\n'); naCasa('commit', '-qam', 'chore: b'); suite(); commitDoSubagente(); grava('a.js', '3\n'); }, 'git push origin main', 'livre'],
	['índice com conteúdo não testado e árvore testada', () => { editaNaCasa('a.js', '2\n'); suite(); grava('a.js', '3\n'); naCasa('add', 'a.js'); grava('a.js', '2\n'); novaSessao(); }, 'git commit -m "feat: x"', 'deny'],
	['índice não testado que o -a atualiza', () => { editaNaCasa('a.js', '2\n'); suite(); grava('a.js', '3\n'); naCasa('add', 'a.js'); grava('a.js', '2\n'); novaSessao(); }, COMMITA, 'livre'],
	['índice não testado que o git add atualiza', () => { editaNaCasa('a.js', '2\n'); suite(); grava('a.js', '3\n'); naCasa('add', 'a.js'); grava('a.js', '2\n'); novaSessao(); }, 'git add a.js && git commit -m "feat: x"', 'livre'],
	['commit parcial do conteúdo testado, em outra sessão', () => { editaNaCasa('a.js', '2\n'); grava('.gitignore', 'ignorado\nx\n'); suite(); naCasa('add', 'a.js'); novaSessao(); }, 'git commit -m "feat: x"', 'livre'],
	['fetch e merge no mesmo comando', () => { suite(); naCasa('branch', 'alvo'); commitDoSubagente(); }, 'git fetch origin && git merge alvo', 'deny'],
	['branch -f e merge no mesmo comando', () => { suite(); naCasa('branch', 'alvo'); novoNoGalho(); commitDoSubagente(); }, 'git branch -f alvo galho && git merge alvo', 'deny'],
	['worktree aninhada removida depois do verde', () => { naCasa('worktree', 'add', '-q', '--detach', aninhada); editaNaCasa('a.js', '2\n'); suite(); naCasa('worktree', 'remove', '--force', aninhada); }, COMMITA, 'livre'],
	['repositório aninhado que ganha commit', () => { repositorioAninhado(); editaNaCasa('a.js', '2\n'); suite(); commitaEm(path.join(casa, 'solto [1]'), 'chore: y'); }, 'git add . && git commit -m "feat: x"', 'livre'],
	['suíte que grava arquivo rastreado', () => { editaNaCasa('a.js', '2\n'); const fim = suiteDeAgora(() => grava('.gitignore', 'ignorado\ngerado\n')); gravadoEm('.gitignore', fim - 100); }, COMMITA, 'livre'],
	['arquivo mudado pelo shell depois do fim da suíte', () => { editaNaCasa('a.js', '2\n'); const fim = suiteDeAgora(() => {}); grava('.gitignore', 'ignorado\ngerado\n'); gravadoEm('.gitignore', fim + 1000); }, COMMITA, 'deny'],
	['worktree sem a configuração ignorada, suíte lá e merge', () => { grava('.gitignore', '.claude\n'); naCasa('rm', '-q', '-r', '--cached', '.claude'); naCasa('commit', '-qam', 'chore: ignora'); naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge galho', 'livre'],
	['fix com verde registrado aqui e vermelho só depois, na outra', () => { naWorktree(); editaNaCasa('a.js', '2\n'); suite(); suite({ passou: false, cwd: galho }); }, 'git commit -am "fix: x"', 'deny'],
	['correção durante a suíte, desfeita depois', () => { editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('a.js', '3\n') }); editaNaCasa('a.js', '2\n'); }, COMMITA, 'deny'],
	['correção durante a suíte, desfeita depois, em outra sessão', () => { editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('a.js', '3\n') }); grava('a.js', '2\n'); novaSessao(); }, COMMITA, 'deny'],
	['edição em worktree aninhada durante a suíte', () => { naCasa('worktree', 'add', '-q', '--detach', aninhada); editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('a.js', '9\n', aninhada) }); novaSessao(); }, COMMITA, 'livre'],
	['documentação editada durante a suíte', () => { editaNaCasa('a.js', '2\n'); suite({ durante: () => editaNaCasa('docs/a.md', 'x\n') }); novaSessao(); }, COMMITA, 'livre'],
	['suíte numa worktree já removida', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); naCasa('worktree', 'remove', '--force', galho); commitDoSubagente(); }, 'git merge galho', 'livre'],
	['push de outra branch escondido num script', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'python -c "import os; os.system(\'git push origin galho\')"', 'deny'],
	['suíte que grava arquivo no último milissegundo', () => { editaNaCasa('a.js', '2\n'); const fim = suiteDeAgora(() => grava('.gitignore', 'ignorado\ngerado\n')); fs.utimesSync(path.join(casa, '.gitignore'), fim / 1000, (fim + 0.7) / 1000); }, COMMITA, 'livre'],
	['push com --all abreviado', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push --al origin', 'deny'],
	['push com --mirror abreviado', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push --mirr origin', 'deny'],
	['push com opção curta agrupada', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git push -fd origin galho', 'deny'],
	['push com configuração na linha', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'git -c push.default=matching push', 'deny'],
	['push sem ref com push.default matching', () => { suite(); novoNoGalho(); commitDoSubagente(); naCasa('config', 'push.default', 'matching'); }, 'git push', 'deny'],
	['push sem ref com refspec no remoto', () => { suite(); novoNoGalho(); commitDoSubagente(); naCasa('config', 'remote.origin.push', 'refs/heads/galho'); }, 'git push origin', 'deny'],
	['push sem ref na configuração padrão', () => { suite(); commitDoSubagente(); }, 'git push --force-with-lease -u origin', 'livre'],
	['merge com --strategy abreviado', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git merge --strat=ours galho', 'deny'],
	['merge com configuração na linha', () => { naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, 'git -c branch.main.mergeOptions=-sours merge galho', 'deny'],
	['PR de outra branch com opções agrupadas', () => { suite(); novoNoGalho(); commitDoSubagente(); }, 'gh pr create -fH galho', 'deny'],
	['push antes do merge', () => { headNaoTestado(); }, "git push origin main && git merge galho", 'deny'],
	['PR antes do merge', () => { headNaoTestado(); }, "gh pr create --fill && git merge galho", 'deny'],
	['push antes do commit', () => { headNaoTestado(); grava('a.js', '2\n'); }, "git push && git commit -am \"feat: x\"", 'deny'],
	['merge --squash e push', () => { headNaoTestado(); }, "git merge --squash galho && git push", 'deny'],
	['merge --no-commit e push', () => { headNaoTestado(); }, "git merge --no-commit --no-ff galho && git push", 'deny'],
	['gh pr checkout e merge do PR', () => { suite(); novoNoGalho(); commitDoSubagente(); }, "gh pr checkout 12 && gh pr merge --squash", 'deny'],
	['gh co e push', () => { suite(); novoNoGalho(); commitDoSubagente(); }, "gh co 12 && git push", 'deny'],
	['git config e push', () => { suite(); novoNoGalho(); commitDoSubagente(); }, "git config push.default matching && git push", 'deny'],
	['variável no lugar do remoto', () => { suite(); novoNoGalho(); commitDoSubagente(); }, "A=\"origin galho\"; git push $A", 'deny'],
	['PR com lista no corpo', () => { suite(); commitDoSubagente(); }, "gh pr create --title \"feat: x\" --body \"- Refatora o README\"", 'livre'],
	['merge com mergeoptions na configuração', () => { naCasa('config', 'branch.main.mergeoptions', '-s ours'); naWorktree(); grava('a.js', '2\n', galho); suite({ cwd: galho }); commitaEm(galho, 'chore: b'); commitDoSubagente(); }, "git merge --no-ff galho", 'deny'],
	['remoto mirror sem valor', () => { suite(); novoNoGalho(); commitDoSubagente(); fs.appendFileSync(path.join(casa, '.git', 'config'), '[remote "x"]\n\tmirror\n'); }, "git push x", 'deny'],
	['registro de prova ilegível', () => { editaNaCasa('a.js', '2\n'); suite(); for (const p of fs.readdirSync(path.join(casa, '.git', 'alicerce', 'provas'))) fs.writeFileSync(path.join(casa, '.git', 'alicerce', 'provas', p), '{'); }, COMMITA, 'livre'],
]) {
	recomeca();
	prepara();
	espera(`portão, conteúdo: ${nome}`, chama(comando, extra?.()).veredito, esperado);
}
recomeca();
editaNaCasa('a.js', '2\n');
naCasa('add', 'a.js');
const indiceAntes = naCasa('ls-files', '-s').stdout;
suite();
espera('portão, conteúdo: a suíte não muda o índice', naCasa('ls-files', '-s').stdout, indiceAntes);
espera('portão, conteúdo: a suíte não muda a árvore', naCasa('status', '--short').stdout.trim(), 'M  a.js');
grava('a.js', '3\n');
espera('portão, conteúdo: o motivo nomeia o arquivo que mudou', String(/Mudou depois do verde: a\.js/.test(chama(COMMITA).motivo)), 'true');
recomeca();
editaNaCasa('a.js', '2\n');
naCasa('worktree', 'add', '-q', '--detach', aninhada);
suite();
grava('b.js', 'x\n', aninhada);
commitaEm(aninhada, 'feat: b');
espera('portão, conteúdo: commit em worktree aninhada não derruba o verde', chama('git add . && git commit -m "feat: x"').veredito, 'livre');

recomeca();
grava('a.js', 'A0\n');
naCasa('add', 'a.js');
grava('a.js', 'B0\n');
espera1s();
const daArvore = () => naCasa('cat-file', '-p', `${arvoreDeTrabalho(casa)}:a.js`).stdout;
espera('conteúdo: edição do mesmo tamanho no mesmo segundo do git add', daArvore(), 'B0\n');
const objetos = () => naCasa('count-objects', '-v').stdout;
fs.writeFileSync(path.join(casa, 'dump.bin'), '');
fs.truncateSync(path.join(casa, 'dump.bin'), 60 * 1024 * 1024);
const objetosAntes = objetos();
espera('conteúdo: não rastreado grande demais não vira prova', String(arvoreDeTrabalho(casa)), 'null');
espera('conteúdo: não rastreado grande demais não enche o .git', objetos(), objetosAntes);

const REAL = path.join(os.homedir(), '.claude', 'projects', 'C--Users-jbrav-source-pm-interview', '7f37361e-f11a-4a36-be16-a6e27f9f1682.jsonl');
if (!fs.existsSync(REAL)) {
	console.log('pulado: transcript real ausente nesta máquina');
} else {
	const copia = path.join(base, 'real.jsonl');
	const subReal = path.join(REAL.replace(/\.jsonl$/, ''), 'subagents');
	const subCopia = path.join(base, 'real', 'subagents');
	const instante = (linha) => {
		try {
			return Date.parse(JSON.parse(linha).timestamp);
		} catch {
			return NaN;
		}
	};
	const linhas = fs.readFileSync(REAL, 'utf8').split('\n');
	fs.writeFileSync(path.join(repo, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\nmodificado\n');
	git('reset', '-q');
	for (const corte of [635, 1457, 1853]) {
		const cortadas = linhas.slice(0, corte - 1);
		fs.writeFileSync(copia, cortadas.join('\n') + '\n');
		// Os subagentes cortados no mesmo instante que o principal.
		const fim = cortadas.reduce((maior, l) => Math.max(maior, instante(l) || -Infinity), -Infinity);
		fs.rmSync(subCopia, { recursive: true, force: true });
		fs.mkdirSync(subCopia, { recursive: true });
		for (const f of fs.readdirSync(subReal).filter((n) => n.endsWith('.jsonl'))) {
			fs.writeFileSync(path.join(subCopia, f), fs.readFileSync(path.join(subReal, f), 'utf8').split('\n').filter((l) => instante(l) <= fim).join('\n') + '\n');
		}
		const inicio = process.hrtime.bigint();
		const r = portao('git commit -a -m "chore: trilha"', { transcript_path: copia });
		const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
		espera(`portão: transcript real cortado antes da linha ${corte}`, r.veredito, 'deny');
		console.log(`tempo do hook no corte ${corte}: ${Math.round(ms)} ms`);
	}
}

fs.rmSync(base, { recursive: true, force: true });
console.log(falhas === 0 ? '\nTODOS OK' : `\n${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
