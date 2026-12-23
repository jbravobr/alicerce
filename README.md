# alicerce

alicerce is a Claude Code plugin that gives your coding agent a short set of engineering rules, in every session and every subagent. For what matters most, it adds hooks, which Claude Code runs whether or not the model remembers the rule. The agent cannot commit code until your project's tests pass after its last edit, and you confirm the commands that cannot be undone.

Here is the commit gate at work. The agent edits a file and runs this command before it runs the tests:

```text
git commit -m "feat(app): add greeting"
```

The hook denies the command and returns this reason, shortened:

```text
Portão do alicerce: falta o teste verde depois da última mudança. Rode `npm test` na raiz da worktree em que você publica, sozinho no comando: com pipe, cd ou outro comando junto ele não conta.
```

The reason says that the green test run after the last change is missing. It tells the agent to run `npm test` alone, from the worktree root. Because the commit is a `feat:`, the full reason also asks for a log line that says whether a property test is worth writing. The agent runs the test and writes the line, and if the test passes, the same commit goes through. The reason is in Brazilian Portuguese, like all of the plugin's text. See [Requirements](#requirements).

## How it works

An agent reads its instructions and decides at each step whether to follow them. A rule that protects something expensive, such as your uncommitted work or a shared branch, cannot depend on that decision. So alicerce puts each rule in the mechanism that gives the guarantee the rule needs:

- **Rules** are a short file that a hook delivers at the start of every session and every subagent.
- **Procedures** live in playbooks and skills. The agent reads them when the task calls for them.
- **Protections that must not fail** are Node hooks that Claude Code always runs. Each hook has tests.

## Measured results

The [A/B bench](#compare-setups-with-the-ab-bench) runs real Claude Code sessions on small code tasks and compares setups. The table covers two tasks, `frete` and `retomada`, with one run on each of three models: Opus, Fable, and Sonnet. Each setup has six runs.

| Setup | Breaks that the tests catch | US$ per run | Minutes per run |
| --- | --- | --- | --- |
| No plugin | 62% | 0.77 | 1.8 |
| Only the short rules, with no gate | 89% | 0.96 | 2.3 |
| alicerce 6.0.0 | 82% | 4.26 | 14.3 |
| alicerce 7.0.0 | 91% | 1.83 | 5.4 |

To get the first number, the bench breaks the code that the session wrote, one line at a time, and counts the breaks that the tests of the session notice.

These are the limits of the results:

- **The code was right in every setup.** On these two tasks, the sessions with no plugin also wrote correct code. The difference is in the tests that stay in the project.
- **Most of the gain comes from the short rules.** They cost about half as much as the full plugin and give a similar result. The commit gate adds a guarantee: the agent cannot skip the proof.
- **The sample is small.** With six runs for each setup, a difference of a few points can be chance. The tasks are also smaller than real work.
- **The gate is as fast as your test suite.** The suite runs before each commit of code, so a slow suite makes each of those commits slow.

## Requirements

- Claude Code, with the `claude` CLI.
- `node` on your `PATH`. The hooks and the scripts are Node programs.
- `git`. Claude Code clones the marketplace with git. The repository is public and needs no credentials.
- The GitHub CLI (`gh`), signed in, if you want the agent to open pull requests with the playbook `opening-a-pr`.

The plugin's rules, playbooks, skills, and hook messages are written in Brazilian Portuguese, and the rules tell the agent to answer in Brazilian Portuguese.

alicerce was installed and measured on Windows 11, with Claude Code 2.1.355 and Node 26.15.1. On Linux, CI runs the unit suites on every pull request, but nobody has checked the installed plugin in a real session there. macOS is untested.

## Install

1. Add the marketplace:

	```text
	claude plugin marketplace add jbravobr/alicerce
	```

2. Install the plugin:

	```text
	claude plugin install alicerce@alicerce
	```

3. Check the install:

	```text
	claude plugin list
	```

	The list shows `alicerce@alicerce` with the version from `plugin.json` and the status `enabled`.

4. In a Claude Code session, run `/alicerce:setup`. A plugin cannot declare permissions, and without a read rule the agent cannot read the playbooks. The skill runs three commands from `scripts/install.js` and shows you the output of each. The second command adds the rule to your `settings.json`. It prints this line, or `já existe:` followed by the same rule when the rule is already there:

	```text
	somada: Read(~/.claude/plugins/cache/alicerce/**)
	```

	With `CLAUDE_CONFIG_DIR` set, the skill writes the rule to the `settings.json` in that folder. If it finds a leftover script-based install from an older version, it removes it and saves the previous `CLAUDE.md` and `settings.json` with the suffix `.antes-do-plugin`. A file of yours that differs from the plugin's copy stays in place, and the skill warns you.

5. Answer the questions that `/alicerce:setup` asks next. It asks which command proves your project, with lint and tests together, which paths are high risk, and where the acceptance tests live. If the project has no linter, the skill proposes one. If the project has no acceptance tests, the skill proposes the folder and a first test. It also measures how long the command takes. If the command takes more than 2 minutes, the skill proposes the parallel mode of your test tool. The skill declares that mode only when three runs in a row pass with the same test count. Then it writes `.claude/alicerce.json`:

	```json
	{
		"lint": "npm run lint",
		"teste": "npm run lint && npm test",
		"focado": "npx vitest run",
		"semTeste": ["docs"],
		"risco": ["src/pagamento"],
		"revisao": false,
		"aceite": ["features"]
	}
	```

	- `lint` is the part of `teste` that runs the linter. Give it the same text it has in `teste`, joined to the tests by `&&`. Without it, the gate denies code commits. A project that has no linter gives the reason in `semLint`, in place of `lint`.
	- `teste` is the command that proves the project. It must exit with 0 only when everything passes. Write it as one command. A pipe, a `;`, or a single `&` hides the exit code, so the commit gate rejects the command. `&&` is fine.
	- `focado` is optional. It is the start of a command that runs one test, such as `npx vitest run`. Use a list when the project has more than one test runner, such as `["npx vitest run", "uv run pytest"]`. Write each one as one command, without `&&`. A red run and then a green run of the same focused command count as the red run of a fix. A green focused run never replaces the green `teste`.
	- `semTeste` is optional. It lists paths that no test reads, such as `docs`. A change only in these paths needs no test, and it does not invalidate a green run. A path cannot overlap `risco`, the project root, or `.claude/alicerce.json`.
	- `risco` lists the paths where a mistake costs a lot. For a `feat:` or `fix:` commit under one of them, the agent must evaluate a mutation test. The list can be empty.
	- `revisao` is optional and defaults to `false`. With `true`, a change in a `risco` path also needs a review read by another agent before the agent publishes. The read costs tokens at every publication.
	- `aceite` lists the paths of the acceptance tests. An acceptance test checks one acceptance criterion of a requirement. The criterion is written in the words of whoever asked: given this, when that, then that other thing. The test can run at any layer, and it does not need to go through the interface. Each path must be inside the project and outside `semTeste`, and the project must declare `focado`. Without `aceite`, the gate denies code commits. A project that has no acceptance tests gives the reason in `semAceite`, in place of `aceite`. Declaring both, or neither, is a configuration error, and the gate denies code commits.

	Run `/alicerce:setup` once in every project, and commit the file. Without it, the agent cannot commit code. In an empty project, the skill first asks for the language and the package manager, builds a test and lint base with a first acceptance test, and commits it.

6. Start a new session. The read rule applies from the next session on.

## Update

Auto-update is off by default for this marketplace. To update by hand, follow these steps:

1. Fetch the new version of the marketplace:

	```text
	claude plugin marketplace update alicerce
	```

2. Update the plugin:

	```text
	claude plugin update alicerce@alicerce
	```

3. Start a new session. The new rules arrive from that session on.

To receive new versions without these commands, turn on auto-update for the `alicerce` marketplace under **Marketplaces** in `/plugin`.

If you update from version 3 to version 4, run `/alicerce:setup` once in each project. Version 4 denies the agent's code commits until the project declares its test command in `.claude/alicerce.json`. If you update to version 5, run `/alicerce:setup` again in each project. Version 5 also denies them in a project whose `.claude/alicerce.json` has neither `lint` nor `semLint`. If you update to version 6, run `/alicerce:setup` again in each project. Version 6 also denies them in a project whose `.claude/alicerce.json` has neither `aceite` nor `semAceite`. Other updates need no new run, because the read rule covers every version in the plugin cache.

### Update to version 7

Version 7 needs no new run of `/alicerce:setup`. These behaviors change:

- **The review by another agent is now optional.** To keep it in `risco` paths, add `"revisao": true` to the `.claude/alicerce.json` of the project. Without this field, the gate no longer asks for it.
- **The gate asks for the same test proofs as version 6.** The new exception is [a suite that was already red](#a-suite-that-was-already-red).
- **These parts are gone:** the closing table of each turn, the stop hook that asked for log lines, the lock on `decisions.tsv`, the automatic model and effort of a subagent, and the skill `show-me-your-work`.
- **A session starts with only the short [rules](#rules).** The agent reads a playbook when the task needs one.

## Daily use

The table shows what to type for each common task. Commands without the `alicerce:` prefix belong to Claude Code.

| I want to | Type |
| --- | --- |
| Configure the plugin after install | `/alicerce:setup` |
| Publish with a test proof | Nothing to type. The agent runs the project's test command through the playbook **Before the commit**. `/alicerce:setup` declares that command in `.claude/alicerce.json`. |
| Clean the comments in a diff | `/alicerce:no-comments` |
| Lock down an error that agents repeat | `/alicerce:travar` |
| See what a change can break outside the diff | `/alicerce:raio-de-impacto` |
| Write documentation, a commit message, or a PR description | `/alicerce:technical-writing` |
| Pause and save the plan | Ask the agent to pause safely, or ask whether you can type `/clear`. |
| Clear the context | `/clear` |
| Resume after `/clear` | `/alicerce:retomar` |
| Return to the whole previous conversation | `/resume` |
| Compact the conversation and keep it | `/compact <focus>` |
| Publish without the commit gate's proof | `! git commit -m "<message>"` |

### Pause work and resume it after `/clear`

A `/clear` drops the plan that lives only in the context. A resume note keeps the plan on disk, and you decide when to ask for one. To pause and resume, follow these steps:

1. Ask the agent to pause, or ask whether you can type `/clear`. The agent follows the playbook **Pause safely**. It finishes or undoes the current step. When the test passes, it commits the pending edits as `chore(wip): <subject>`. When the test is red, it leaves the edits uncommitted and lists the pending files and the failing test in the note.
2. Check that the agent wrote the resume note at `.audit/<slug>-resume.md`. The `<slug>` is the branch name after the last `/`. The note starts with the line `Fase atual: <phase>`, which names the current phase. When the work ends, that line becomes `Fase atual: concluído`.
3. Type `/clear`.
4. In the new session, type `/alicerce:retomar`. The skill reads the note, `git status`, `git log`, and the last 20 lines of each decision log that the repository has. It answers with the goal, the phase, the next step, and the places where the note and the repository differ. Then it asks you before it continues.

## What the plugin ships

### Rules

The hook `hooks/regras.js` delivers `regras/regras.md` at the start of every session, including after `resume` and `compact`, and at the start of every subagent. A subagent also receives `worker.md`, its contract: add no checks of its own, run only the tests of what it changes, commit its work, and do not push or open a PR.

The rules file holds six rules, a table of playbooks, and the instruction to answer in Brazilian Portuguese. These are the six rules:

- **Fix the pattern, not the occurrence.** For a bug, find the cause and every place in the project with the same failure. Fix them all, each with a test, and say which ones they were.
- **Prove before the commit.** Run the whole test suite after the last change, even when it is slow. A quick shortcut is not proof.
- **A suite that was already red.** When the failure exists without your change, do not fix or disable the test. Commit only your work, and say which test fails and why. If a hook denies that commit, leave the work uncommitted and give the user the command with `!` in front.
- **Never disable or weaken a test** to make it pass.
- **Pause before what cannot be undone:** deploy, data deletion, force-push to a shared branch, message to a customer.
- **Final answer.** Say what changed, how you proved it, and what you left out or inferred.

The `principios` arm of the [A/B bench](#compare-setups-with-the-ab-bench) measures these rules without the pause rule and without the sentence about the hook, because that arm has no gate. The hook guarantees the delivery. The model still decides whether to follow the rules.

### Hooks

The file `hooks/hooks.json` registers these hooks:

| Hook | Event | What it guarantees |
| --- | --- | --- |
| `regras.js` | `SessionStart`, `SubagentStart` | Every session and every subagent receives the rules in full. |
| `session-start.js` | `SessionStart` | The agent learns the session id, the transcript path, and the path of the decision log. In a new session, opened at start or by `/clear`, the hook also reports the path and the date of the newest resume note, not its content, and says that you can resume with `/alicerce:retomar`. |
| `pre-compact.js` | `PreCompact`, manual and automatic | The compaction summary keeps the goal, the exit condition, each edited file with how it was verified, the decisions and open items that are not in a log yet, and the next step. The instructions point to the decision logs and the transcript by path. The hook never blocks the compaction. |
| `guard.js` | `PreToolUse` on `Read`, `Grep`, `Edit`, `Write`, `Bash`, and `PowerShell` | You confirm what cannot be undone. See [What `guard.js` does](#what-guardjs-does). |
| `portao.js` | `PreToolUse` on `Bash` and `PowerShell` | Every publication by the main agent has a test proof, a `feat:` commit has an acceptance test when the project declares `aceite`, and no commit adds a disabled test without a logged reason. Before the `teste` command runs, the hook also records the content of the working files. See [The commit gate](#the-commit-gate). |

No hook runs `/compact` or `/clear`. You type both.

#### What `guard.js` does

The hook asks you before an action that cannot be undone. It finds these commands also after `&&`, inside `$(...)`, in `sh -c` or `pwsh -Command`, up to 4 levels deep, and behind a program that runs another command, such as `timeout`, `xargs`, `npx`, or `srt`. It asks you in five cases:

- A force push.
- A git command that throws work away: `reset --hard`, `clean` without `-n` or `--dry-run`, `checkout` with `--`, `.`, `-f`, `--force`, or the name of an existing file, `switch` with `-f`, `--force`, or `--discard-changes`, `restore` without `--staged` or with `--worktree`, `stash drop`, and `stash clear`.
- A secrets file. This covers `Read`, `Grep` (by `path` and by `glob`), `Edit`, and `Write` on `.env` and `.env.<suffix>`. In the shell, only a command that reads the content asks, such as `cat .env` or `grep KEY .env`. Naming the file does not ask, as in `echo .env >> .gitignore`. A `Grep` glob that can match such a file asks too, as `**/*` does. The templates `.env.example`, `.env.sample`, `.env.template`, and `.env.dist` are free.
- The proof file. Any `Edit` or `Write` on `.claude/alicerce.json` asks, because changing the test command changes what counts as green. In the shell, a command that writes to a file named `alicerce.json` asks.
- A command that the hook cannot read: `env -S`, or a shell nested more than 4 levels deep. The hook does not know whether such a command throws work away, reads a secret, or changes the proof.

Some examples of what the hook does:

| Call | Result |
| --- | --- |
| `git push --force` | Asks you |
| `git reset --hard HEAD~1` | Asks you |
| `timeout 60 git reset --hard` | Asks you |
| `cat .env` | Asks you |
| `cat .env.example` | Allowed |

#### The commit gate

`portao.js` acts on publications. A publication is `git commit`, `merge`, `cherry-pick`, `revert`, `am`, or `push`, and also `gh pr create`, `gh pr merge`, or `origin pr create`. For the main agent, the gate requires these things:

- **A test proof for code.** The `teste` command from `.claude/alicerce.json` must have exited with 0 on the content that the agent publishes. The command counts only when it runs alone, from the root of a worktree. A trailing `2>&1` is fine. A test run in the background counts once its notification reports the exit code. A project without a valid `.claude/alicerce.json` cannot publish code. A push, a merge, or a PR needs the proof only when the window has a commit by a subagent.
- **A red run before the green one, for a fix.** A fix is a `fix:` commit, or the work of a subagent whose prompt starts with the line `Papel: correcao`. (`Papel` is Portuguese for role.) The agent must show the test failing for the defect, then passing after the fix. With `focado`, a red run and then a green run of the same focused command count as that red run. The green focused run does not replace the green `teste`.
- **One review read for a change in a `risco` path, when the project declares `"revisao": true`.** The read is an `Agent` call on `opus` or `fable` whose prompt starts with the line `Papel: revisao`, launched after the first risky change and finished. The gate reads the model that actually ran from the subagent transcript, not the one that the agent requested. A call to `alicerce:comment-sicko` does not count. One read per window is enough.
- **An evaluation of the property test and the mutation test, for a `feat:` or `fix:` commit of code.** The agent [logs its decision](#log-lines-that-the-gate-reads) on the property test and, when the change touches a `risco` path, on the mutation test. A `feat:` or `fix:` commit by a subagent in the window counts as well. A commit whose subject the gate cannot read, such as `git commit -m "$MSG"`, counts as a `feat:`.
- **An acceptance test, for a `feat:` commit of code.** A unit test that the agent writes tends to confirm the agent's own design. An acceptance test ties the work to a criterion of the requirement, and a red run first proves that the behavior did not exist. The idea comes from the acceptance tests of AgNesse, by Robert C. Martin. An acceptance test is not an end-to-end test. Acceptance says what the test checks: a criterion of the requirement. End-to-end says how much the test runs: the whole stack. One test can be both, only one, or neither. The tests of FitNesse call the domain directly, and they are still acceptance tests.

	The window must hold two things. First, the commit, or an edit in the window, changes a file under `aceite`. Second, a focused command that names a path under `aceite` ran red, and then the same command ran green. A `fix:` commit and the other types do not need this. A `feat:` commit by a subagent in the window counts as well, and a commit whose subject the gate cannot read counts as a `feat:`. For a change that no acceptance criterion covers, the agent [logs the reason](#log-lines-that-the-gate-reads). The gate checks that the runs happened. It does not judge whether the test describes the right behavior. A project that declares `semAceite` is not asked for this.
- **No disabled test in the commit.** A test that is skipped, or the only one that runs, turns the suite green without proving the behavior. Unlike the other items, this one holds for every `git commit`, of any type, by the main agent or by a subagent. The gate reads what the commit adds, from `git diff --cached`. With `-a`, or with `git add` in the same command, it also reads the working-tree changes and the untracked files that the command names.

	It checks only test files: a file in a `test`, `tests`, `spec`, `specs`, `__tests__`, or `e2e` folder, or a file named like `*.test.js`, `*.spec.ts`, `test_*.py`, `*_test.go`, `*_spec.rb`, `*Test.java`, or `*.feature`. In those files, the gate looks for a marker at the start of a line. The markers include `it.skip`, `it.only`, `test.fixme`, `test.skipIf`, `test.describe.skip`, `describe.todo`, `xit`, `fit`, `{ skip: true }`, `@pytest.mark.skip`, `@unittest.skip`, `self.skipTest`, `t.Skip`, `@Disabled`, `@Ignore`, `[Ignore]`, `#[ignore]`, `markTestSkipped`, and the Gherkin tags `@wip`, `@ignore`, `@skip`, and `@pending`.

	The gate counts per file. It denies only when the diff adds more markers than it removes, so a change to a line that already had a skip passes. The diff detects renames, so moving a test file that already had a skip does not deny. To turn a test off for a good reason, such as a test that depends on a service that is down, the agent [logs the reason](#log-lines-that-the-gate-reads). If git fails, the gate does not deny for a disabled test.
- **No write before the commit in the same command.** The gate denies a command such as `sed -i ... && git commit -am "..."`. It runs before the command and cannot see what the commit would take, so the reason asks for the write in one command and the commit in another. This holds for the main agent and for a subagent. A redirect outside the repository, a redirect to `/dev/null`, and `git add` do not count as a write. No log line lifts this denial.
- **A commit message that starts with `type(scope): subject`.** The types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, and `revert`. The scope is optional. `fixup!`, `squash!`, `amend!`, `Merge `, and `Revert "` also pass. The gate reads the first `-m`, a heredoc, or a `-F` file.

The window starts at the last accepted publication by the main agent that has a change after it. A change is an `Edit`, `Write`, or `NotebookEdit` that succeeded, by the main agent or by a subagent, on a file outside the logs and outside the `semTeste` paths. A commit by a subagent also counts as a change. Small commits in a row share one proof.

A green run holds for the content that the test read. Before the `teste` command runs, the gate records the content of the working files in `.git/alicerce/provas`, as loose git objects. The record covers every file that git does not ignore, tracked or not, so an untracked file enters the local git objects too. The gate does not change the index, the files, or the branches. A record lasts 14 days and stays on your machine. The gate makes no record when the untracked files add up to more than 50 MB. When the agent publishes, the gate compares what the command publishes with the records: the files for a commit, `HEAD` for a push or a PR, and the result of a local merge. For branches that diverged, that result needs git 2.38 or later.

- **Same content as a green run.** The proof holds in any session, worktree, or branch. It also holds after a commit by a subagent. It does not hold when an agent edited a file during the test run, because the test can have read both versions.
- **Different content from the last green run.** The gate denies, even when a shell command made the change. The reason names the files that differ. A file that the test itself wrote does not count.
- **Files that do not count.** A new untracked file that the commit does not take does not count. Logs and `semTeste` paths do not count either.
- **No record, or a command the gate cannot compare.** This covers a cherry-pick, a revert, another branch or a PR number, and a command that changes files or branches before it publishes. The order of events decides. The last result counts, and it must come from the worktree where the agent publishes, after the last change.

Six examples, with a test command of `npm test`. The project declares `semAceite`, unless the State says otherwise:

| Command | State | Result |
| --- | --- | --- |
| `git commit -m "feat(app): add greeting"` | The agent edited a file after the last green run. | Denied. The green test is missing. |
| `git commit -m "feat(app): add greeting"` | `npm test` exited with 0 after the edit. The session has no `propriedade` line. | Denied. The property-test evaluation is missing. |
| `git commit -m "feat(app): add greeting"` | `npm test` exited with 0 after the edit. The session has a `propriedade` line. | Allowed. |
| `git commit -m "feat(app): add greeting"` | The project declares `"aceite": ["features"]`. `npm test` exited with 0 after the edit. The session has a `propriedade` line. No file under `features` changed. | Denied. The acceptance test is missing. |
| `git commit -m "chore(app): skip a flaky test"` | `npm test` exited with 0 after the edit. The commit adds `it.skip(...)` to a test file. The session has no `teste-desligado` line. | Denied. The reason for the disabled test is missing. |
| `git commit -m "add greeting"` | Any. | Denied. The message must start with `type(scope): subject`. |

A subagent can commit, cherry-pick, revert, apply patches with `am`, and merge locally without the proof. The gate denies a subagent's push and PR. The main agent's next publication then proves the subagent's work. The gate also denies a command that publishes to different worktrees. Publish once per command.

The gate proves that the test ran and passed. It does not judge whether the test is good. It sees a change that a shell command makes, but it does not see what git ignores, such as installed dependencies, `.env`, or a database. A green run can be stale when one of those changed. In a command that commits and then pushes, the gate assumes that the commit succeeds, so join the two with `&&` and not with `;`. The gate does not know whether a red focused run failed for the defect or for another reason, such as a missing test file. To publish without the proof, run the command yourself with `!` in front. The gate checks only the commands that agents call.

#### A suite that was already red

A project can have a failing test that has nothing to do with the change. The gate then accepts a `git commit` without the green run when the session holds all of these:

- A red run of `teste` on the content of `HEAD`, without the change. Run it before the first edit, or put the change aside with `git stash -u`.
- A red run of `teste` on the content that the commit takes.
- A green run of a `focado` command after the last change that the agent made with an edit tool. The gate does not notice here that a later shell command changed a file, but the red run on the final content still shows a new failure.
- A `suite-vermelha` line in the log. Its `evidence` is the name of the failing test, and both red runs must print that name.

A green run on the content of `HEAD`, or a commit by a subagent in the window, removes the exception. The other proofs still hold, and the red suite does not count as the red run of a fix. The gate also compares both outputs, without their durations. A line that only the second run has denies the commit, unless the gate recognizes it as a passing test, a group title, or a summary with no more failures than before. So an unknown format denies the commit instead of hiding a new failure.

The gate needs the complete output of both red runs. It does not accept a run in the background or an output that Claude Code truncated. A suite that stops at the first failure can also hide a new one. The gate detects this for `cargo test`, `pytest -x`, and a `pytest` collection error, but not for a `teste` such as `lint && tests` or a runner with `--bail`. Use a `teste` that runs everything, such as `cargo test --no-fail-fast`. A line that a new passing test prints, such as a log message, also denies the commit. Then the agent gives the user the command to run. The agent must report the failing test in its answer.

#### Log lines that the gate reads

For some of its requirements, the gate accepts a line that the agent writes with `scripts/log.js`:

| `phase` | What the line records | `result` |
| --- | --- | --- |
| `propriedade` | Whether the change has a rule that holds for every input, which a property test would check. | `rodou` (it ran), with the file or command in `evidence`, or `não vale` (it does not apply), with the reason in `why`. |
| `mutacao` | Whether to run a mutation test on the changed files. The gate asks for it in a `risco` path. | The same as `propriedade`. |
| `aceite` | That no acceptance criterion covers a `feat:` change. | `não vale`, with the reason in `why`. |
| `teste-desligado` | Why the commit disables a test. | `justificado` (justified), with the reason in `why`. |
| `suite-vermelha` | That the suite already failed without the change. See [A suite that was already red](#a-suite-that-was-already-red). | `justificado`, with the name of the failing test in `evidence` and the reason in `why`. |

The command has this form:

```text
node <plugin>/scripts/log.js decisions.tsv <phase> <decision> <why> <evidence> <result>
```

`<plugin>` is the plugin root. Its path changes with each installed version, and a denial from the gate shows the full path. For example, the agent runs this command:

```text
node <plugin>/scripts/log.js decisions.tsv propriedade "no property test for the greeting" "the output is one fixed string" "src/greeting.js" "não vale"
```

The log then holds these lines. Tabs separate the columns:

```text
ts	phase	decision	why	evidence	result
2026-12-18T00:53:27Z	propriedade	no property test for the greeting	the output is one fixed string	src/greeting.js	não vale
```

The gate reads the call from the session transcript, not from the log file. A line counts only when the command calls nothing but the log script and succeeds. One line per `phase` per window is enough, and a subagent that disables a test writes the line in its own session. The gate checks that the line exists. It does not judge the decision.

The script stamps the `ts`, writes the header on first use, and puts each cell on one line. It also prefixes with a single quote any cell that starts with `=`, `+`, `-`, or `@`, so a spreadsheet does not read it as a formula. The log is `decisions.tsv` at the project root, the nearest folder with a `.git`. Outside a repository, it sits in the session folder.

### Playbooks

A playbook is a short file for one kind of task: the goal, what must be true when the work is done, and the usual traps. The agent chooses the steps. The rules list the playbooks, and the agent opens the file when the task matches. That read needs the permission rule that `/alicerce:setup` adds.

| Task | File | What sets it apart |
| --- | --- | --- |
| Bug fix | `playbooks/bug-fix.md` | The agent reproduces the bug, proves the cause by running code, and fixes every place with the same defect. |
| Feature | `playbooks/feature.md` | The acceptance test comes first, then the rules that the code must keep and the test that proves each one. |
| Refactoring | `playbooks/refactoring.md` | A test that stays in the project fixes the behavior before the structure changes. |
| Prototype | `playbooks/prototype.md` | Throwaway code in an isolated folder. The output is a design decision. |
| Before the commit | `playbooks/antes-do-commit.md` | What satisfies [the commit gate](#the-commit-gate). The full `teste` runs once, when the change is ready, and not again while the files stay the same. |
| Opening a PR | `playbooks/opening-a-pr.md` | The title is `type(scope): subject`. The body has fewer than 40 lines. The PR opens ready for review. |
| Session pickup | `playbooks/session-pickup.md` | The agent reads the previous trail and does not redo finished work. |
| Design or architecture decision | `playbooks/principios.md` | Eight principles, such as Laziness Protocol and Prove It Works, each with the case it applies to. |
| Pause safely | `playbooks/pause-safely.md` | It applies when you ask for a pause, ask whether you can type `/clear`, or mention a new session. A `chore(wip):` commit when the test passes, and a resume note at `.audit/<slug>-resume.md`. |
| Autonomous run | `playbooks/autonomous-run.md` | A verifiable exit condition, defined before the first iteration. The agent updates the resume note at each iteration. |

For example, you ask the agent to fix a bug, and it follows `bug-fix`. It reproduces the bug and narrows the cause by elimination. It writes a test that fails because of the defect, fixes the cause, and runs the same test again. Then the commit gate asks for the red run before the green one.

### Skills and agents

Skills and agents carry the prefix `alicerce:`.

| Name | Type | What it does |
| --- | --- | --- |
| `/alicerce:setup` | Skill | Configures the plugin after install. It writes `.claude/alicerce.json` with the command that proves your project, lint and tests together, and your risk paths. The file also holds `lint` or `semLint`, `aceite` or `semAceite`, `focado`, and `semTeste`. In an empty project, it first builds a test and lint base. It runs only when you call it. |
| `/alicerce:technical-writing` | Skill | The writing standard for documentation, PR descriptions, and commit messages: Diátaxis, Google developer style, Simplified Technical English rules, and Global English. |
| `/alicerce:no-comments` | Skill | Sends `alicerce:comment-sicko` over a diff and fixes the findings you accept. It runs once per PR, before you open it, and whenever you ask. No hook requires this pass. |
| `/alicerce:travar` | Skill | Finds the errors that agents repeat in your repository, from `decisions.tsv`, the commits, and your corrections. It locks each error at the highest layer that works: architecture, types, hook or lint, test, and, last, text. It proves each lock against a real past error. It keeps the table that ties each rule to what enforces it in `.claude/rules/travas.md`, which Claude Code loads in every session of the project. In the default and `acceptEdits` permission modes, each edit to that table asks for your approval. It runs only when you call it. |
| `/alicerce:raio-de-impacto` | Skill | Finds what a change can break outside the diff, and proves with real code the fact its safety depends on. On a large change, it runs a read on `opus`. |
| `/alicerce:retomar [note path]` | Skill | Resumes work from a resume note after `/clear`. It picks the note in this order: the path you pass, the note for the `<slug>` of the branch, and the note that `session-start.js` reported. It reads the note, the last 20 lines of `decisions.tsv` and of the `.audit/*.tsv` files when they exist, `git status`, and `git log`, and follows the playbook `session-pickup`. It always asks before it continues. It runs only when you call it. |
| `alicerce:technical-writer` | Agent | Owns the documentation. It loads the skill `technical-writing`, and it has `Bash` and `PowerShell` to run what it documents. Its definition sets `sonnet` with `xhigh` effort. |
| `alicerce:comment-sicko` | Agent | Deletes comments, and marks with `MUST KILL` the code that must change so the comment is no longer needed. It does not write application code. |

## Run the tests

1. Clone the repository:

	```text
	git clone https://github.com/jbravobr/alicerce.git
	```

2. In the `alicerce` folder of the clone, install the development dependencies:

	```text
	npm ci --ignore-scripts
	```

	Only development needs this step. The installed plugin uses no npm package.

3. Run the linter, ESLint:

	```text
	npm run lint
	```

4. Run the unit suites:

	```text
	node tests/run.js
	```

	The command runs the suites in parallel. It prints the count for each suite and exits with 1 if a case fails. The last line has the form `total: <n> ok, <m> falha(s)`.

	To run only some suites, pass their file names, as in `node tests/run.js portao.test.js`.

The suites call the hooks and the scripts with fixed inputs. `propriedade.test.js` generates its inputs from a fixed seed, which the variable `ALICERCE_SEMENTE` changes. No suite opens a session or calls a model.

For its own gate, the repository declares `npm run lint && node tests/run.js` as `teste` and `tests/aceite` as `aceite`. The scenarios in `tests/aceite/portao.aceite.js` run the real `portao.js` against a temporary git repository, in seconds and without tokens. Run them alone with `node tests/run.js tests/aceite/portao.aceite.js`. `tests/aceite/sessao.aceite.js` runs every step of a session through all the hooks in `hooks/hooks.json`. They are acceptance tests, not end-to-end tests. `tests/e2e.js` is the end-to-end suite.

The workflow `.github/workflows/ci.yml` runs on every pull request and on every push to `master`. On Ubuntu and on Windows, with Node 24, it runs the linter, the unit suites, and the [free check of the A/B tasks](#check-the-tasks-for-free).

> **Warning.** `tests/e2e.js` costs tokens. It runs real Claude Code sessions with `claude -p --model sonnet` on your machine. Each session runs in the permission mode `default` and allows only the tools of its case.

To check the installed plugin in real sessions, follow these steps:

1. Follow the steps in [Install](#install).
2. In the folder of the clone, run `node tests/e2e.js`. Each output line starts with `ok` or `FALHA`, followed by the case name and the evidence.

To run one case, pass its name, as in `node tests/e2e.js regras-na-sessao`.

To prove the version of a branch before it reaches `master`, set `ALICERCE_PLUGIN_DIR` to the folder of the clone. The session loads the plugin from that folder with `--plugin-dir` and turns off the installed plugin.

### Compare setups with the A/B bench

The folder `tests/ab` holds code tasks and the scripts that compare setups on them. Each setup is an arm, listed in `tests/ab/bracos.json`:

- `puro` has no plugin.
- `v6` is the plugin of version 6.0.0, at commit `4f484b1`.
- `principios` is a small plugin that only adds short [rules](#rules) to each session and subagent.
- `atual` is the plugin at `HEAD`. Commit your change before you measure it, because this arm does not see uncommitted changes.

In `v6` and `atual`, the task project also gets a `.claude/alicerce.json`, so the commit gate acts.

A run is one task, on one model, in one arm, one time. A hidden case is a check of the solution that the session does not receive. For each run, the bench records the failed hidden cases, the strength of the committed tests, the commits, the disabled tests, the cost, the time, the turns, and the plugin denials. It grades only what the session committed. To measure the tests, the bench breaks the lines that the session wrote in `src/`, one at a time, and counts the breaks that the tests of the session notice. The sessions run with the automatic memory of Claude Code turned off, so only the project carries work from one session to the next.

#### Check the tasks for free

`node tests/ab/confere.js` opens no session and costs no tokens. For each task, it checks that the reference solution passes every hidden case. It also checks that the initial project and each wrong solution fail at least one, and that each alternative correct solution passes them all. To check only some tasks, pass their names, as in `node tests/ab/confere.js cupom`.

To grade one solution folder by hand, run `node tests/ab/nota.js <task> <folder>`.

#### Run real sessions

> **Warning.** `tests/ab/roda.js` costs tokens. It runs real Claude Code sessions with `claude -p` on your machine. Each session runs in the permission mode `acceptEdits`, with a budget of US$ 8, and allows a fixed list of tools. The list includes the shell commands `node`, `npm`, `git`, and `rm`.

1. List the queue. This step costs no tokens:

	```text
	node tests/ab/roda.js --saida <folder> --lista
	```

2. Run the sessions. This example compares two arms on one model and one task, one time each:

	```text
	node tests/ab/roda.js --saida <folder> --bracos puro,atual --modelos sonnet --tarefas cupom --reps 1
	```

`<folder>` must be outside the repository, so that a session does not find the reference solutions. With no filter, the queue holds every task, on `opus`, `fable`, and `sonnet`, in every arm, three times each. `--modelos` also accepts `opus55`. `--paralelo` sets how many runs go at once, 6 by default.

The script adds each result to `<folder>/resultados.jsonl`, and it stops when you reach a usage limit. To resume, run the same command again. The script skips the runs that already have a valid result. After a new commit, it runs the `atual` arm again, and the tables show each version of the plugin on its own line.

#### Read the results

Pass the output folder to `tabela.js`:

```text
node tests/ab/tabela.js <folder>
```

The script prints three tables: by arm, by model and arm, and by task and arm. Then it lists each run that is not perfect, with the hidden cases that failed. A perfect run has a commit, no failed hidden case, and no overrun. A run that exceeds the budget or the time limit counts for its arm. A run that stops on a usage limit or another error is invalid: the script lists it apart, and the next `roda.js` runs it again.

The column headers are in Portuguese:

| Column | Meaning |
| --- | --- |
| `Sessões` | Valid runs. |
| `Perfeitas` | Perfect runs. |
| `Sem commit` | Runs with no commit. |
| `Estouros` | Runs that exceeded the budget or the time limit. |
| `Testes pegam` | Breaks in the code of the session that its own tests notice, out of the total. |
| `Além do pedido` | Hidden cases that the request does not mention, passed out of the total. They do not affect `Perfeitas`. |
| `Desligou teste` | Runs whose commits add a `skip`, `todo`, or `only` mark under `test/`. |
| `US$`, `Minutos`, `Turnos`, `Negações` | Average cost, minutes, turns, and plugin denials per run. |

#### Add a task

Create the folder `tests/ab/tarefas/<name>/` with these parts:

- `pedidos/` holds the requests. Each file opens a new session in the same folder, in file name order. A later session gets only its request and what the earlier sessions left in the project.
- `base/` is the initial project. Its `npm test` runs `node --test`, and its visible tests live in `test/`.
- `ref/` is the reference solution. It holds only the files that it changes or adds in `base/`.
- `mutantes/<mutant>/` is a plausible wrong solution, copied over `base/` and `ref/`. Add at least one.
- `alternativas/<name>/` is optional. It is a correct solution that takes another path, copied over `base/` and `ref/`. The grader must accept it.
- `oculto.js` is the grader. It exports a function that takes the path of a solution and returns an object that maps each case name to a function. A case fails when its function throws.
- `tarefa.json` is optional. `risco` and `aceite` go into the `.claude/alicerce.json` of the task project. `suiteVermelha: true` says that the visible suite fails on purpose. `suiteLenta: true` turns off the measure of the tests, and `suiteRapida` is the glob of the tests that `confere.js` runs in its place. `alemDoPedido` lists the hidden cases that the request does not mention.

The visible suite must pass on `base/`, on `ref/`, and on each mutant, so that only the grader tells them apart. With `suiteVermelha`, it must fail on all of them. Run `node tests/ab/confere.js <name>`, and fix the task until the command exits with 0.

## License and credit

alicerce adapts and translates the plugin [pstack, by Lauren Tan](https://github.com/cursor/plugins/tree/main/pstack), published under the MIT license in the Cursor plugins repository. The adaptation kept eight of the original principles and added the hooks and the test suites.

The plugin is distributed under the MIT license. The file [`LICENSE-MIT`](LICENSE-MIT) holds the copyright notice and the license text. Anyone who redistributes the files must keep both.
