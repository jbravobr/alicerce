const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTAO = path.join(__dirname, '..', 'hooks', 'portao.js');
const { analisa, linhaDoTempo, decide, evento, publica, tem } = require(PORTAO);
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

const resumo = (a) => [publica(a) && 'publica', tem(a, ['commit']) && 'commit', a.todos && 'todos', a.nomeiaCodigo && 'código', a.pasta && `pasta=${a.pasta}`, ...a.mensagens.map((m) => `msg=${m}`)].filter(Boolean).join(' ') || 'nada';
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
	["git commit -m \"$(cat <<'EOF'\nfeat: x\n\nCo-Authored-By: y\nEOF\n)\"", 'publica commit'],
	['git commit -qa -m "chore: trilha`n`ncorpo"; git log --oneline -1', 'publica commit todos'],
	['echo $(date) && git push', 'publica'],
	['git push origin main', 'publica'],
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
	[`node "${path.join(__dirname, '..', 'scripts', 'fechamento.js').replace(/\\/g, '/')}" s1 principal nao-fez "git commit" "o usuário pediu sem commit"`, 'nada'],
	[`node "${path.join(__dirname, '..', 'scripts', 'fechamento.js').replace(/\\/g, '/')}" s1 a1 nao-fez "git push e gh pr create" "ficam com o principal"`, 'nada'],
	[`node "${path.join(__dirname, '..', 'scripts', 'fechamento.js')}" s1 principal pulou "git commit do decisions.tsv" "depois"`, 'nada', 'powershell'],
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
	["git add decisions.tsv && git commit -F - <<'EOF'\nchore: trilha\n\nObjetivo: x\nEOF", 'publica commit'],
	['git commit -m "chore: trilha" < /dev/null', 'publica commit msg=chore: trilha'],
	["cat > notas.md <<'EOF'\nDepois rode git commit e git push.\nEOF", 'nada'],
	['cat <<-EOF\n\tgit push\n\tEOF\ngit status', 'nada'],
	["git commit -m \"$(cat <<'EOF'\nfix: it's fine\nEOF\n)\"", 'publica commit'],
	['git commit -F - <<< "chore: trilha"', 'publica commit'],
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
const mudanca = (min, origem = 'principal') => evento.mudanca(T(min), 'src/a.js', origem);
const publicacao = (min) => evento.publicacao(T(min), 'git commit -m "feat: x"');
const commitDeSubagente = (min, origem = 'subagente') => evento.commitDeSubagente(T(min), 'git commit -m "feat: b"', origem);
const sicko = (min, concluido = T(min + 0.5)) => evento.revisao(T(min), { id: `s${min}`, agente: 'alicerce:comment-sicko', prompt: 'revise o diff', model: 'opus', concluido });
const agente = (min, model, prompt = 'Papel: revisao\nrevise o diff', concluido = T(min + 0.5)) => evento.revisao(T(min), { id: `a${min}${model}`, agente: 'general-purpose', prompt, model, concluido });
const digitou = (min) => ({ tipo: 'mensagem-do-usuario', ts: T(min) });
const rodada = (min) => [mudanca(min), sicko(min + 1), agente(min + 2, 'fable'), agente(min + 3, 'opus')];
const assento = (min, prompt = 'Papel: revisao\nrevise o delta', model = 'opus', concluido, leve = true) => ({ ...agente(min, model, prompt, concluido), leve });
const grave = (min, model) => assento(min, undefined, model, undefined, false);
const correcao = (min) => [mudanca(min), sicko(min + 1), assento(min + 2)];
const COMMIT = analisa('git commit -m "feat: x"');
const PUSH = analisa('git push');
const SEM_FATOS = { indice: [], arvore: [] };
const veredito = (r) => (r.libera ? 'libera' : `nega: ${r.falta.join(', ')}`);
for (const [nome, eventos, acao, fatos, esperado] of [
	['nada mudou, nada a revisar', [], COMMIT, SEM_FATOS, 'libera'],
	['mudança sem revisão', [mudanca(1)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['mudança com revisão completa', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'Opus')], COMMIT, SEM_FATOS, 'libera'],
	['só opus no painel', [mudanca(1), sicko(2), agente(3, 'opus')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['par em prompts diferentes', [mudanca(1), sicko(2), agente(3, 'fable', 'Papel: revisao\na'), agente(4, 'opus', 'Papel: revisao\nb')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['só fable', [mudanca(1), sicko(2), agente(3, 'fable')], COMMIT, SEM_FATOS, 'nega: painel'],
	['sicko não concluído', [mudanca(1), sicko(2, false), agente(3, 'fable'), agente(4, 'opus')], COMMIT, SEM_FATOS, 'nega: sicko'],
	['par com um lado não concluído', [mudanca(1), sicko(2), agente(3, 'fable', undefined, false), agente(4, 'opus')], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['revisão antes da última publicação não conta', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5), mudanca(6)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['push logo depois do commit aceito', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5)], PUSH, SEM_FATOS, 'libera'],
	['mudança antes da publicação, revisão depois', [mudanca(1), publicacao(2), sicko(3)], PUSH, SEM_FATOS, 'libera'],
	['commit de subagente na janela', [commitDeSubagente(1)], PUSH, SEM_FATOS, 'nega: sicko, painel'],
	['índice com código', [], COMMIT, { indice: ['src/a.js'], arvore: [] }, 'nega: sicko, painel'],
	['índice só com logs', [], COMMIT, { indice: ['decisions.tsv', '.audit/t.tsv'], arvore: ['src/a.js'] }, 'libera'],
	['índice com o fechamento do turno', [], COMMIT, { indice: ['decisions.tsv', '.audit/fechamento.jsonl'], arvore: ['src/a.js'] }, 'libera'],
	['-a com código na árvore', [], analisa('git commit -a -m "chore: x"'), { indice: [], arvore: ['src/a.js'] }, 'nega: sicko, painel'],
	['-a só com log na árvore', [], analisa('git commit -a -m "chore: x"'), { indice: [], arvore: ['decisions.tsv'] }, 'libera'],
	['git add . no mesmo comando', [], analisa('git add . && git commit -m "chore: x"'), SEM_FATOS, 'nega: sicko, painel'],
	['push não olha o índice', [], PUSH, { indice: ['src/a.js'], arvore: [] }, 'libera'],
	['mensagem fora do formato com revisão completa', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus')], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	['mensagem fora do formato sem mudança', [], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: mensagem'],
	['mensagem e revisão faltando', [mudanca(1)], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: sicko, painel, mensagem'],
	// W1: publicação sem mudança depois dela não recomeça a janela.
	['commits seguidos usam a mesma revisão', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5), publicacao(6)], COMMIT, { indice: ['src/b.js'], arvore: [] }, 'libera'],
	['mudança depois do commit recomeça a janela', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5), publicacao(6), mudanca(7)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['painel de desenho antes do código não vale', [sicko(1), agente(2, 'fable'), agente(3, 'opus'), mudanca(4)], COMMIT, SEM_FATOS, 'nega: sicko, painel'],
	['sem mudança na janela, revisão na janela vale', [sicko(1), agente(2, 'fable'), agente(3, 'opus')], COMMIT, { indice: ['src/a.js'], arvore: [] }, 'libera'],
	['correção depois do painel pede sicko novo e assento', [...rodada(1), mudanca(5)], COMMIT, SEM_FATOS, 'nega: sicko, assento'],
	['correção com sicko novo e um assento opus', [...rodada(1), ...correcao(5)], COMMIT, SEM_FATOS, 'libera'],
	['painel de desenho antes do código não abre a regra da correção', [sicko(1), agente(2, 'fable'), agente(3, 'opus'), ...correcao(4)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['primeira revisão com um assento só', correcao(1), COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['correção com assento só em fable', [...rodada(1), mudanca(5), sicko(6), assento(7, undefined, 'fable')], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção com opus de outro papel', [...rodada(1), mudanca(5), sicko(6), assento(7, 'Papel: verificacao\nconfira')], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção com opus sem papel', [...rodada(1), mudanca(5), sicko(6), agente(7, 'opus', 'revise o diff')], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção em que o sicko não vale como assento', [...rodada(1), mudanca(5), evento.revisao(T(6), { id: 's6', agente: 'alicerce:comment-sicko', prompt: 'Papel: revisao', model: 'opus', concluido: T(6.5) })], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção com assento lançado antes da última mudança', [...rodada(1), mudanca(5), sicko(6), assento(7), mudanca(8, 's6'), digitou(9)], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção com assento não concluído', [...rodada(1), mudanca(5), sicko(6), assento(7, undefined, 'opus', null)], COMMIT, SEM_FATOS, 'nega: assento'],
	['correção com assento grave pede o fable', [...rodada(1), mudanca(5), sicko(6), grave(7)], COMMIT, SEM_FATOS, 'nega: assento-grave'],
	['correção com assento grave e o fable no mesmo prompt', [...rodada(1), mudanca(5), sicko(6), grave(7), grave(8, 'fable')], COMMIT, SEM_FATOS, 'libera'],
	['assento leve não apaga o grave da mesma rodada', [...rodada(1), mudanca(5), sicko(6), grave(7), assento(8, 'Papel: revisao\nde novo')], COMMIT, SEM_FATOS, 'nega: assento-grave'],
	['correção depois de assento grave pede o par', [...rodada(1), mudanca(5), sicko(6), grave(7), digitou(8), ...correcao(9)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['par depois de assento grave libera', [...rodada(1), mudanca(5), sicko(6), grave(7), digitou(8), ...rodada(9)], COMMIT, SEM_FATOS, 'libera'],
	['assento grave superado conta para o teto', [...rodada(1), mudanca(5), sicko(6), grave(7), ...rodada(9)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['correção do par que veio depois do grave volta ao assento', [...rodada(1), mudanca(5), sicko(6), grave(7), ...rodada(9), digitou(13), ...correcao(14)], COMMIT, SEM_FATOS, 'libera'],
	['assento grave que conclui depois de outra mudança pede o par', [...rodada(1), mudanca(5), sicko(6), assento(7, undefined, 'opus', T(9), false), mudanca(8), digitou(9.5), sicko(10), assento(11)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['assento grave que conclui depois de outra mudança conta para o teto', [...rodada(1), mudanca(5), sicko(6), assento(7, undefined, 'opus', T(9), false), mudanca(8), sicko(10), assento(11)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['teto: agente de outro papel depois da resposta do usuário não pede outra mensagem', [...rodada(1), ...correcao(5), digitou(8), agente(8.2, 'opus', 'Papel: correcao\nx'), ...correcao(9)], COMMIT, SEM_FATOS, 'libera'],
	['assento leve que conclui depois de outra mudança segue no assento', [...rodada(1), mudanca(5), sicko(6), assento(7, undefined, 'opus', T(9)), mudanca(8), sicko(10), assento(11)], COMMIT, SEM_FATOS, 'libera'],
	['par de outro papel não vale como painel', [mudanca(1), sicko(2), agente(3, 'fable', 'Papel: desenho\nx'), agente(4, 'opus', 'Papel: desenho\nx')], COMMIT, SEM_FATOS, 'nega: painel'],
	['par de outro papel não abre a regra da correção', [mudanca(1), agente(2, 'fable', 'Papel: desenho\nx'), agente(3, 'opus', 'Papel: desenho\nx'), ...correcao(4)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['par de outro papel não encobre o assento grave', [...rodada(1), mudanca(5), sicko(6), grave(7), agente(8, 'fable', 'Papel: verificacao\nx'), agente(9, 'opus', 'Papel: verificacao\nx')], COMMIT, SEM_FATOS, 'nega: assento-grave'],
	['painel incompleto não abre a regra da correção', [mudanca(1), sicko(2), agente(3, 'opus'), ...correcao(5)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['publicação aceita volta a pedir o par', [...rodada(1), publicacao(5), ...correcao(6)], COMMIT, SEM_FATOS, 'nega: painel-sem-fable'],
	['assento superado pede sicko e assento novos', [...rodada(1), ...correcao(5), digitou(8), mudanca(9)], COMMIT, SEM_FATOS, 'nega: sicko, assento'],
	['assento superado conta para o teto', [...rodada(1), ...correcao(5), ...correcao(9)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['teto e o usuário depois da conclusão do último assento', [...rodada(1), ...correcao(5), digitou(7.75), ...correcao(9)], COMMIT, SEM_FATOS, 'libera'],
	['teto e o usuário antes da conclusão do último assento', [...rodada(1), ...correcao(5), digitou(7.25), ...correcao(9)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['correção com painel novo e sem sicko novo', [...rodada(1), mudanca(5), agente(6, 'fable'), agente(7, 'opus')], COMMIT, SEM_FATOS, 'nega: sicko'],
	['correção com sicko e painel novos', [...rodada(1), ...rodada(5)], COMMIT, SEM_FATOS, 'libera'],
	['edição do sicko depois da publicação não invalida o sicko', [...rodada(1), publicacao(5), sicko(6), mudanca(7, 's6'), agente(8, 'fable'), agente(9, 'opus')], COMMIT, SEM_FATOS, 'libera'],
	['commit do sicko não invalida o sicko', [sicko(1), commitDeSubagente(2, 's1'), agente(3, 'fable'), agente(4, 'opus')], PUSH, SEM_FATOS, 'libera'],
	['edição de outro autor antes do painel não derruba o sicko', [mudanca(1), sicko(2), mudanca(3, 's9'), agente(4, 'fable'), agente(5, 'opus')], COMMIT, SEM_FATOS, 'libera'],
	['correção do principal antes do painel não derruba o sicko', [mudanca(1), sicko(2), mudanca(3), agente(4, 'fable'), agente(5, 'opus')], COMMIT, SEM_FATOS, 'libera'],
	['correção do principal com o painel rodando não derruba o sicko', [mudanca(1, 'w1'), sicko(2), agente(3, 'fable', undefined, T(5)), agente(3, 'opus', undefined, T(5)), mudanca(4), agente(6, 'fable'), agente(7, 'opus')], COMMIT, SEM_FATOS, 'libera'],
	['painel lançado antes da edição do sicko', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), mudanca(5, 's2')], COMMIT, SEM_FATOS, 'nega: assento'],
	['edição de um assento do painel pede painel novo', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), mudanca(5, 'a3fable')], COMMIT, SEM_FATOS, 'nega: sicko, assento'],
	['revisão lançada junto com a mudança não conta', [mudanca(1), sicko(1), agente(1, 'fable'), agente(1, 'opus')], COMMIT, SEM_FATOS, 'nega: painel'],
	['duas correções depois do painel, sem o usuário', [...rodada(1), ...rodada(5), ...rodada(9)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['duas correções e o usuário depois da conclusão do último painel', [...rodada(1), ...rodada(5), digitou(8.75), ...rodada(9)], COMMIT, SEM_FATOS, 'libera'],
	['duas correções e o usuário antes da conclusão do último painel', [...rodada(1), ...rodada(5), digitou(8.25), ...rodada(9)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['cada correção depois do teto pede o usuário de novo', [...rodada(1), ...rodada(5), digitou(8.75), ...rodada(9), ...rodada(13)], COMMIT, SEM_FATOS, 'nega: rodadas'],
	['publicação aceita recomeça a contagem das rodadas', [...rodada(1), ...rodada(5), publicacao(9), ...rodada(10)], COMMIT, SEM_FATOS, 'libera'],
	['teto com a mensagem fora do formato', [...rodada(1), ...rodada(5), ...rodada(9)], analisa('git commit -m "arruma coisa"'), SEM_FATOS, 'nega: rodadas, mensagem'],
	// W4: push, merge e PR pedem revisão só com commit de subagente na janela.
	['push depois do commit aceito, com Edit sem commit', [mudanca(1), sicko(2), agente(3, 'fable'), agente(4, 'opus'), publicacao(5), mudanca(6)], PUSH, SEM_FATOS, 'libera'],
	['push com Edit de subagente sem commit', [mudanca(1, 'subagente')], PUSH, SEM_FATOS, 'libera'],
	['push com commit de subagente e revisão depois', [commitDeSubagente(1), sicko(2), agente(3, 'fable'), agente(4, 'opus')], PUSH, SEM_FATOS, 'libera'],
	['merge com commit de subagente', [commitDeSubagente(1)], analisa('git merge feat/x'), SEM_FATOS, 'nega: sicko, painel'],
	['gh pr create com commit de subagente', [commitDeSubagente(1)], analisa('gh pr create --fill'), SEM_FATOS, 'nega: sicko, painel'],
	['origin pr create com commit de subagente', [commitDeSubagente(1)], analisa('origin pr create --status open'), SEM_FATOS, 'nega: sicko, painel'],
	['cherry-pick com mudança na janela', [mudanca(1)], analisa('git cherry-pick abc'), SEM_FATOS, 'nega: sicko, painel'],
	['commit e push juntos seguem a regra do commit', [mudanca(1)], analisa('git commit -am "feat: x" && git push'), SEM_FATOS, 'nega: sicko, painel'],
	// P5: commit pelo texto bruto lê o índice e a árvore; nomeiaCodigo vale em toda publicação.
	['commit pelo texto bruto com código na árvore', [], analisa('timeout 60 git commit -m x'), { indice: [], arvore: ['src/a.js'] }, 'nega: sicko, painel'],
	// R2: o git falhou ao ler os fatos: não sei, e o commit conta como se levasse código.
	['índice ilegível', [], COMMIT, { indice: null, arvore: [] }, 'nega: sicko, painel'],
	['árvore ilegível com -a', [], analisa('git commit -a -m "chore: x"'), { indice: [], arvore: null }, 'nega: sicko, painel'],
	// R3: transcript de subagente ilegível conta como mudança na janela.
	['subagente ilegível e commit', [], COMMIT, { ...SEM_FATOS, subagentesIlegiveis: 1 }, 'nega: sicko, painel'],
	['subagente ilegível e push', [], PUSH, { ...SEM_FATOS, subagentesIlegiveis: 1 }, 'nega: sicko, painel'],
]) espera(`decide: ${nome}`, tenta(() => veredito(decide(eventos, acao, fatos))), esperado);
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

espera('linhaDoTempo: transcript com 300 mil mensagens do usuário', (() => {
	try {
		return String(linhaDoTempo(new Array(300000).fill({ type: 'user', timestamp: '2026-03-01T10:00:00Z', message: { content: 'oi' } }), [], [os.tmpdir()]).length);
	} catch (erro) {
		return erro.message;
	}
})(), '300000');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'alicerce-portao-'));
const repo = path.join(base, 'repo');
fs.mkdirSync(repo);
const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
git('init', '-q');
git('config', 'user.email', 't@t');
git('config', 'user.name', 't');
fs.writeFileSync(path.join(repo, 'decisions.tsv'), 'ts\tphase\tdecision\twhy\tevidence\tresult\n');
fs.writeFileSync(path.join(repo, 'a.js'), '1\n');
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
const revSicko = (fim) => chamada({ subagent_type: 'alicerce:comment-sicko', prompt: 'revise o diff', model: 'opus' }, fim);
const revPainel = (prompt = 'Papel: revisao\nrevise o diff', modelos = ['fable', 'opus'], fim) => modelos.flatMap((model) => chamada({ subagent_type: 'general-purpose', prompt, model }, fim));
const editaNoRepo = () => uso('Edit', { file_path: path.join(repo, 'a.js'), old_string: '1', new_string: '2' });
function commitAceito(comando = 'git commit -m "feat: x"') {
	const u = uso('Bash', { command: comando });
	return [u, resultado(u.message.content[0].id, '[master abc] feat: x')];
}
function transcript(...partes) {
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
espera('portão: código no índice, sem revisão', v('git commit -m "feat: x"'), 'deny');
const negado = portao('git commit -m "feat: x"').motivo;
espera('portão: motivo cita o sicko', String(negado.includes('alicerce:comment-sicko')), 'true');
espera('portão: motivo cita o painel', String(/painel/.test(negado) && /fable/.test(negado)), 'true');
espera('portão: motivo aponta o playbook', String(negado.includes(path.join(__dirname, '..', 'playbooks', 'antes-do-commit.md'))), 'true');
espera('portão: motivo explica a janela', String(negado.includes('última publicação aceita')), 'true');
espera('portão: motivo dá a saída do usuário', String(negado.includes('! git commit')), 'true');
transcript(editaNoRepo(), revSicko(), revPainel());
espera('portão: sicko e par fable+opus concluídos', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko(), revPainel(undefined, ['opus']));
const soOpus = portao('git commit -m "feat: x"');
espera('portão: só opus nega', soOpus.veredito, 'deny');
espera('portão: só opus, motivo cita o painel e o fable', String(/painel/.test(soOpus.motivo) && /opus sem/.test(soOpus.motivo)), 'true');
transcript(editaNoRepo(), revSicko(), revPainel('Papel: revisao\nrevise o diff A', ['fable']), revPainel('Papel: revisao\nrevise o diff B', ['opus']));
espera('portão: par em prompts diferentes', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('async'), revPainel(undefined, undefined, 'async'));
espera('portão: revisão lançada sem conclusão', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('notificado'), revPainel(undefined, undefined, 'notificado'));
espera('portão: revisão concluída por task-notification', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko('fila'), revPainel(undefined, undefined, 'fila'));
espera('portão: task-notification que chega pela fila', v('git commit -m "feat: x"'), 'livre');
transcript(editaNoRepo(), revSicko('falhou'), revPainel(undefined, undefined, 'notificado'));
espera('portão: task-notification com outro status não conclui', v('git commit -m "feat: x"'), 'deny');
transcript(editaNoRepo(), revSicko('erro'), revPainel());
espera('portão: Agent com erro não conta', v('git commit -m "feat: x"'), 'deny');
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
espera('portão: commit só da nota de retomada e do log, sem revisão', v('git commit -m "chore: trilha"'), 'livre');
git('reset', '-q', '.audit/tarefa-resume.md');
fs.writeFileSync(path.join(repo, '.audit', 'fechamento.jsonl'), '{}\n');
git('add', '.audit/fechamento.jsonl');
transcript();
espera('portão: commit só do fechamento do turno e do log, sem revisão', v('git commit -m "chore: trilha"'), 'livre');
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
espera('portão: motivo do push de subagente', String(pushDoSubagente.startsWith('Portão de revisão do alicerce') && pushDoSubagente.includes('agente principal') && pushDoSubagente.includes('antes-do-commit')), 'true');
espera('portão: transcript ausente', v('git commit -m "feat: x"', { transcript_path: path.join(base, 'nao-existe.jsonl') }), 'avisa');
espera('portão: sem transcript_path', v('git commit -m "feat: x"', { transcript_path: undefined }), 'avisa');
espera('portão: transcript ilegível', v('git commit -m "feat: x"', { transcript_path: base }), 'avisa');
espera('portão: entrada ilegível', v('', 'não é json'), 'avisa');
transcript(editaNoRepo(), revSicko(), revPainel(), commitAceito(), editaNoRepo());
espera('portão: mudança nova depois do commit aceito', v('git commit -m "feat: y"'), 'deny');
transcript(editaNoRepo(), revSicko(), revPainel(), commitAceito());
espera('portão: push logo depois do commit aceito', v('git push origin main'), 'livre');
function commitComErro(texto) {
	const u = uso('Bash', { command: 'git commit -m "feat: x"' });
	return [u, resultado(u.message.content[0].id, texto, true)];
}
for (const [nome, texto, esperado] of [
	['commit negado pelo portão não abre janela nova', 'PreToolUse:Bash hook error: Portão de revisão do alicerce: falta a revisão', 'deny'],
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
transcript(editaNoRepo(), revSicko(), revPainel());
const msgRuim = portao('git commit -m "arruma coisa"');
espera('portão: mensagem fora do formato', msgRuim.veredito, 'deny');
espera('portão: motivo dá o formato', String(msgRuim.motivo.includes('type(scope): subject') && !msgRuim.motivo.includes('comment-sicko')), 'true');
espera('portão: mensagem no formato', v('git commit -m "fix(hooks): arruma coisa"'), 'livre');
espera('portão: -F não confere a mensagem', v('git commit -F msg.txt'), 'livre');
espera('portão: motivo da mensagem traz a marca do portão', String(msgRuim.motivo.startsWith('Portão de revisão do alicerce')), 'true');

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
transcript(editaNoRepo(), revSicko(), revPainel());
fs.writeFileSync(path.join(repo, 'a.js'), '2\n');
espera('portão: dois -m com revisão', v('git commit -a -m "feat: x" -m "corpo"'), 'livre');
espera('portão: here-string do PowerShell com revisão', v("git commit -a -m @'\nfeat: x\n\nObjetivo: y\n'@", { tool_name: 'PowerShell' }), 'livre');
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
git('worktree', 'remove', '--force', wt);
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
const bash = (comando, saida = 'ok', erro = false) => {
	const u = uso('Bash', { command: comando });
	return [u, resultado(u.message.content[0].id, saida, erro)];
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
transcript(edita('a.js'), edita('b.js'), revSicko(), revPainel(), bash('git commit -m "test: repro" -- a.js', '[master abc] test: repro'));
espera('portão: revisão, commit de a.js, depois commit de b.js', v('git commit -m "fix: correção"'), 'livre');
transcript(edita('a.js'), revSicko(), revPainel(), bash('git add decisions.tsv && git commit -m "chore: trilha"', '[master abc] chore: trilha'));
espera('portão: revisão, commit da trilha, depois commit do código', v('git commit -m "feat: x"'), 'livre');
transcript(edita('a.js'), revSicko(), revPainel(), bash('rg -n "git push" docs', 'docs/x.md:1:git push'));
espera('portão: rg citando git push não consome a revisão', v('git commit -m "feat: x"'), 'livre');
transcript(revSicko(), revPainel(), edita('a.js'));
espera('portão: revisão antes da primeira mudança não vale', v('git commit -m "feat: x"'), 'deny');
transcript(edita('a.js'), revSicko(), revPainel(), edita('b.js'));
espera('portão: correção depois do painel pede revisão nova', v('git commit -m "feat: x"'), 'deny');
const semNada = portao('git commit -m "feat: x"').motivo;
espera('portão: motivo da correção cita sicko e assento, sem fable', String(semNada.includes('alicerce:comment-sicko') && semNada.includes('basta uma chamada Agent em opus com Papel: revisao') && !semNada.includes('fable')), 'true');
transcript(edita('a.js'), revSicko(), revPainel(), edita('b.js'), revSicko());
const soAssento = portao('git commit -m "feat: x"').motivo;
espera('portão: só o assento falta, motivo pede uma chamada em opus, sem fable', String(soAssento.includes('basta uma chamada Agent em opus com Papel: revisao') && !soAssento.includes('fable') && !soAssento.includes('uma chamada Agent do')), 'true');
const texto = (t) => ({ type: 'assistant', timestamp: ts(), message: { role: 'assistant', content: [{ type: 'text', text: t }] } });
const entrega = (message, { model, effort } = {}) => {
	const e = uso('SubagentHandback', { message });
	return { ...e, ...(effort && { effort }), message: { ...e.message, ...(model && { model }) } };
};
const relatorio = (gravidade, resumo = gravidade) => `### Achado 1: x\n- Local: a.js:1\n- Comando: node t.js\n- Saída: 1, esperado 2\n- Correção: troque 1 por 2\n- Teste: t.js\n- Gravidade: ${gravidade}\n\nGravidade: ${resumo}`;
for (const [nome, papel, partes, esperado] of [
	['baixa pela SubagentHandback', 'revisao', [entrega(relatorio('baixa')), texto('Entregue.')], 'livre'],
	['nenhuma no último texto', 'revisao', [texto('sem achados\n\n**Gravidade:** nenhuma.\n\n| Fechamento | Item |')], 'livre'],
	['alta', 'revisao', [entrega(relatorio('alta'))], 'deny'],
	['média', 'revisao', [entrega(relatorio('média'))], 'deny'],
	['baixa na última linha e alta no achado', 'revisao', [entrega(relatorio('alta', 'baixa'))], 'deny'],
	['baixa sem achado no formato', 'revisao', [entrega('1 achado\nGravidade: baixa')], 'deny'],
	['baixa com comentário', 'revisao', [entrega(relatorio('baixa', 'baixa (lacuna de teste)'))], 'deny'],
	['alta solta e nenhuma na última linha', 'revisao', [entrega('+ Gravidade: alta\n\nGravidade: nenhuma')], 'deny'],
	['sem a linha', 'revisao', [entrega('sem achados')], 'deny'],
	['baixa só antes da entrega', 'revisao', [texto(relatorio('baixa')), entrega('achado grave')], 'deny'],
	['sem transcript do assento', 'revisao', null, 'deny'],
	['baixa com outro papel', 'verificacao', [entrega(relatorio('baixa'))], 'deny'],
	['nenhuma, mas o agente rodou em sonnet', 'revisao', [entrega('Gravidade: nenhuma', { model: 'claude-sonnet-5-5' })], 'deny'],
	['nenhuma, com effort abaixo do papel', 'revisao', [entrega('Gravidade: nenhuma', { model: 'claude-opus-5-5', effort: 'medium' })], 'deny'],
	['nenhuma, com effort max', 'revisao', [entrega('Gravidade: nenhuma', { model: 'claude-opus-5-5', effort: 'max' })], 'livre'],
	['nenhuma, com effort high e xhigh', 'revisao', [entrega('x', { model: 'claude-opus-5-5', effort: 'high' }), entrega('Gravidade: nenhuma', { model: 'claude-opus-5-5', effort: 'xhigh' })], 'livre'],
	['nenhuma, com effort high e medium', 'revisao', [entrega('x', { model: 'claude-opus-5-5', effort: 'high' }), entrega('Gravidade: nenhuma', { model: 'claude-opus-5-5', effort: 'medium' })], 'deny'],
	['nenhuma, em opus e high', 'revisao', [entrega('Gravidade: nenhuma', { model: 'claude-opus-5-5', effort: 'high' })], 'livre'],
]) {
	const antes = [edita('a.js'), revSicko(), revPainel(), edita('b.js'), revSicko()];
	const lancado = revPainel(`Papel: ${papel}\nrevise o delta`, ['opus']);
	transcript(...antes, lancado);
	if (partes) {
		subagente(partes);
		fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), JSON.stringify({ agentType: 'general-purpose', toolUseId: lancado[0].message.content[0].id }));
	}
	espera(`portão: correção com um assento opus, gravidade ${nome}`, v('git commit -m "feat: x"'), esperado);
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
}
for (const [nome, naConclusao, naRetomada, esperado] of [
	['alta e retomado com nenhuma', relatorio('alta'), 'Gravidade: nenhuma', 'deny'],
	['baixa e retomado sem a linha', relatorio('baixa'), 'resposta à pergunta', 'livre'],
]) {
	const antes = [edita('a.js'), revSicko(), revPainel(), edita('b.js'), revSicko()];
	const primeira = entrega(naConclusao);
	const lancado = revPainel('Papel: revisao\nrevise o delta', ['opus']);
	transcript(...antes, lancado);
	subagente(primeira, entrega(naRetomada));
	fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), JSON.stringify({ agentType: 'general-purpose', toolUseId: lancado[0].message.content[0].id }));
	espera(`portão: assento concluído com ${nome} vale pela conclusão`, v('git commit -m "feat: x"'), esperado);
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
}
{
	const antes = [edita('a.js'), revSicko(), revPainel(), edita('b.js'), revSicko()];
	const primeira = entrega(relatorio('alta'));
	const lancado = revPainel('Papel: revisao\nrevise o delta', ['opus'], 'notificado');
	const id = lancado[0].message.content[0].id;
	subagente(primeira, entrega('Gravidade: nenhuma'));
	transcript(...antes, lancado, usuario(aviso(id, 'completed')));
	fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), JSON.stringify({ agentType: 'general-purpose', toolUseId: id }));
	espera('portão: assento em segundo plano vale pela primeira notificação', v('git commit -m "feat: x"'), 'deny');
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
}
transcript(edita('a.js'), revSicko(), revPainel(), edita('b.js'), revSicko(), revPainel());
espera('portão: correção com sicko e painel novos', v('git commit -m "feat: x"'), 'livre');
{
	const primeira = [...edita('a.js'), ...revSicko(), ...revPainel(), ...bash('git commit -am "feat: a"', '[master abc] feat: a')];
	const lancado = revSicko();
	const edicaoDoSicko = edita('b.js');
	const painel = revPainel();
	const meta = (conteudo) => fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), conteudo);
	subagente(edicaoDoSicko);
	transcript(primeira, lancado, painel);
	meta(JSON.stringify({ agentType: 'alicerce:comment-sicko', toolUseId: lancado[0].message.content[0].id }));
	espera('portão: edição do sicko depois da publicação não invalida o sicko', v('git commit -m "feat: x"'), 'livre');
	meta(JSON.stringify({ agentType: 'alicerce:comment-sicko', toolUseId: 'toolu_outro' }));
	espera('portão: edição de outro subagente antes do painel não derruba o sicko', v('git commit -m "feat: x"'), 'livre');
	meta('não é json');
	espera('portão: .meta.json ilegível, edição antes do painel', v('git commit -m "feat: x"'), 'livre');
	fs.rmSync(path.join(pastaSub, 'agent-1.meta.json'));
	espera('portão: sem .meta.json, edição antes do painel', v('git commit -m "feat: x"'), 'livre');
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
}
for (const [papel, esperado] of [['revisao', 'livre'], ['correcao', 'deny']]) {
	const antes = [...edita('a.js'), ...revSicko()];
	const painel = revPainel(`Papel: ${papel}\nrevise o diff`);
	subagente(bash('git init -q /tmp/r && git -C /tmp/r commit --allow-empty -m "test: sonda"', '[master abc] test: sonda'));
	fs.writeFileSync(path.join(pastaSub, 'agent-1.meta.json'), JSON.stringify({ agentType: 'general-purpose', toolUseId: painel[2].message.content[0].id }));
	transcript(antes, painel);
	espera(`portão: commit do assento do painel com Papel: ${papel}`, v('git commit -m "feat: x"'), esperado);
	fs.rmSync(path.join(base, 'sessao'), { recursive: true, force: true });
}
const rodadaNoRepo = () => [...edita('a.js'), ...revSicko(), ...revPainel()];
const digitado = (texto) => ({ ...usuario(texto), origin: { kind: 'human' } });
const notificacao = (id) => ({ ...usuario(aviso(id, 'completed')), origin: { kind: 'task-notification' } });
function pergunta(erro) {
	const u = uso('AskUserQuestion', { questions: [{ question: 'Autoriza a rodada 3?', options: [{ label: 'Sim' }, { label: 'Pausar' }] }] });
	return [u, resultado(u.message.content[0].id, 'Your questions have been answered: "Autoriza a rodada 3?"="Sim".', erro)];
}
transcript(rodadaNoRepo(), rodadaNoRepo(), rodadaNoRepo());
const teto = portao('git commit -m "feat: x"');
espera('portão: duas correções depois do painel, sem o usuário', teto.veredito, 'deny');
espera('portão: motivo do teto pede a mensagem do usuário, numa frase só', String(teto.motivo === 'Portão de revisão do alicerce: depois de 2 revisões seguidas de mudança, a publicação espera uma mensagem digitada pelo usuário depois da conclusão da última revisão.'), 'true');
for (const [nome, entrada, esperado] of [
	['mensagem com origin human', () => digitado('pode seguir'), 'livre'],
	['mensagem sem origin', () => usuario('pode seguir'), 'livre'],
	['mensagem sem origin em blocos de texto', () => usuario([{ type: 'text', text: 'pode seguir' }]), 'livre'],
	['task-notification', () => notificacao('toolu_x'), 'deny'],
	['resposta do AskUserQuestion', () => pergunta(false), 'livre'],
	['AskUserQuestion com erro', () => pergunta(true), 'deny'],
	['mensagem na fila com origin human', () => ({ type: 'attachment', timestamp: ts(), attachment: { type: 'queued_command', prompt: 'pode seguir', commandMode: 'prompt', origin: { kind: 'human' } } }), 'livre'],
	['notificação na fila', () => naFila('toolu_x'), 'deny'],
	['resultado de ferramenta', () => resultado('toolu_x', 'ok'), 'deny'],
	['saída de hook com isMeta', () => ({ ...usuario('Stop hook feedback: grave uma linha no log'), isMeta: true }), 'deny'],
	['resumo da compactação', () => ({ ...usuario('This session is being continued from a previous conversation.'), isCompactSummary: true }), 'deny'],
]) {
	transcript(rodadaNoRepo(), rodadaNoRepo(), entrada(), rodadaNoRepo());
	espera(`portão: teto, ${nome} depois do último painel`, v('git commit -m "feat: x"'), esperado);
}
function rodadaAssincrona(antesDaConclusao) {
	const inicio = [...edita('a.js'), ...revSicko()];
	const lancados = revPainel(undefined, undefined, 'async');
	const meio = antesDaConclusao.map(digitado);
	return [...inicio, ...lancados, ...meio, ...lancados.filter((e) => e.type === 'assistant').map((e) => notificacao(e.message.content[0].id))];
}
transcript(rodadaNoRepo(), rodadaAssincrona(['pode seguir']), rodadaNoRepo());
espera('portão: teto, mensagem do usuário antes da conclusão do último painel', v('git commit -m "feat: x"'), 'deny');
transcript(rodadaNoRepo(), rodadaAssincrona([]), digitado('pode seguir'), rodadaNoRepo());
espera('portão: teto, mensagem do usuário depois da notificação do último painel', v('git commit -m "feat: x"'), 'livre');
transcript(edita('a.js'), revSicko(), revPainel(), bash('git commit -am "feat: a" && git push', 'Exit code 128\n[master abc] feat: a\nfatal: The current branch has no upstream branch', true), edita('b.js'));
espera('portão: commit && push com erro no push abre janela nova', v('git commit -am "feat: b"'), 'deny');
transcript(edita('a.js'), revSicko(), revPainel(), bash('git commit -am "feat: x"', '[master abc] feat: x'), edita('b.js'));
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
espera('portão: commit de subagente pede revisão no push', v('git push origin main'), 'deny');
espera('portão: commit de subagente pede revisão no origin pr create', v('origin pr create --status open'), 'deny');
espera('portão: commit de subagente pede revisão no gh pr -R create', v('gh pr -R o/r create --fill'), 'deny');
transcript(revSicko(), revPainel());
espera('portão: commit de subagente e revisão depois, push', v('git push origin main'), 'livre');
subagente(bash('git add b.js && git commit -m "feat: b"', 'fatal: pathspec b.js did not match', true));
transcript();
espera('portão: commit de subagente com erro não conta', v('git push origin main'), 'livre');
subagente(bash('timeout 60 git commit -am "feat: b"', '[master abc] feat: b'));
transcript();
espera('portão: commit de subagente só pelo texto bruto não conta', v('git push origin main'), 'livre');
// Com commit de subagente na janela, o push pede revisão: o leitor que executa comando e o programa desconhecido caem no texto bruto.
subagente(bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b'));
transcript();
for (const c of [`awk 'BEGIN{system("git push")}'`, 'sed -n 1e\\ git\\ push x', 'rg --pre ./x "git push"', 'xargs -a f git push', 'ssh h git push', 'npx foo "git push"']) espera(`portão: ${c} com commit de subagente, sem revisão`, v(c), 'deny');
espera('portão: rg -n citando git push continua livre', v('rg -n "git push" docs'), 'livre');
const commitAntes = bash('git add b.js && git commit -m "feat: b"', '[master abc] feat: b');
const desconhecido = bash('npx foo "git push"');
const edicaoDepois = edita('a.js');
subagente(commitAntes);
transcript(desconhecido, edicaoDepois);
espera('portão: programa desconhecido citando git push não abre janela nova', v('git push origin main'), 'deny');
transcript(desconhecido, edicaoDepois, revSicko(), revPainel());
espera('portão: programa desconhecido citando git push, com revisão depois', v('git push origin main'), 'livre');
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
