# Implementation notes

The Git bundle is implemented and installed in the `web` profile. The host half is active. The client half is a right-sidebar tab type and a Conversation view tab, contributed to the Host client graph and loaded on the next window reload.

Both halves are TypeScript. `src/host/` compiles with `tsc` to `dist/`, which is the package entry; `src/client/` is bundled by esbuild to `client.js` in the harness module-loader format. The wire shapes the two halves exchange live in `src/contract.ts`. `npm run typecheck` checks both projects, `npm test` loads the built bundle in jsdom and the compiled host entry in Node, and `npm run build` produces `dist/` and `client.js`. The built output is committed because the profile links this folder and the harness imports it without a build step.

## Package

The package name is `dsh-git-desk`. The source folder stays `dsh-git`. The bundle row id, the insert name, and the client module id are `dsh-git-desk`. The right-sidebar slot keys stay `dsh-git`, so the UI keys and stored layout preferences did not change.

## What exists

| Path | Role |
| --- | --- |
| `package.json` | Bundle manifest, `dsh.client`, locale and icon exports |
| `cordis.patch.yml` | One host row, `dsh-git-desk` |
| `src/contract.ts` | Wire shapes shared by both halves |
| `src/host/index.ts` | Host entry, `/git-rpc` route registration |
| `src/host/lib/types.ts` | Host service contracts: subprocess, workspace registry, connection, web server |
| `src/host/lib/exec.ts` | `ctx.subprocess` runner, timeout, cancellation, error mapping |
| `src/host/lib/parse.ts` | Porcelain v2, numstat, zero-context hunks, full-file rows, log, stash |
| `src/host/lib/git.ts` | Status, versions, diff, block edits, commit, branch, sync, log, stash, conflicts, history actions |
| `src/host/lib/rpc.ts` | Endpoint dispatch, payload narrowing, workspace resolution |
| `src/host/lib/http.ts` | Authenticated `/git-rpc` envelope over `ctx.connection.admit` |
| `src/host/lib/ai.ts` | One `ctx.llm` call over the staged patch; model comes from `agentDefaultModel` |
| `dist/` | Compiled host output; the package entry is `dist/host/index.js` |
| `src/client/main.ts` | Right-sidebar tab body and title, Conversation view tab, Start-guide card, compact and wide layouts, split and unified diff, commit menu, dialogs, locales, styles |
| `src/client/harness.ts` | The client services the harness injects |
| `client.js` | Built client bundle in the module-loader format |
| `scripts/build.mjs` | esbuild bundle and loader wrapper |
| `tests/host.test.mjs`, `tests/client.test.mjs` | Host entry and route, bundle registration and first render |
| `locale/en.json`, `locale/zh.json` | Plugin Manager title and description |
| `icon.png` | Plugin Manager icon, approved periwinkle artwork at 512 × 512 pixels, below DSH's 256 KiB limit |

## Placement

The Git surface is a right-sidebar tab type and a Conversation view, not a global panel. Both mount the same `GitPanel`; the view passes `surface: 'view'`. The bundle's own `cordis.patch.yml` also disables the Harness rows that ship their own Git surfaces, so this panel is the only one after an install.

- `ctx.sidebarRightTabs.register` contributes the type, the guide card, and the tab title.
- `sidebar.right.pane.tab` supplies the body under the definition id `dsh-git`.
- `sidebar.right.pane.tab.title` supplies the chip content.
- `conversation.view` supplies the **Git** tab in the session view strip, after Chat and Trajectory, with the same body in the full session column.
- The Start guide lists a **Git changes** card. Picking it opens the tab in the right pane.
- The bundle patch disables `worktree`, `tool-worktree`, `forge`, `forge-github`, `forge-session`, and `forge-panel`, so no change request tab, New worktree option, or `create_worktree` tool is mounted. `workspace-changes` stays on because `ui-deliverables` injects its service.
- The body reads the current session's workspace from `useSessions` and the workspace registry. The panel is tied to the session, so each project opens its own repository.
- The type does not contribute to `sidebar.panellist`, so no Git item appears above the Workspace session list.

The right pane is narrow. Changes, History, and Stashes are styled with native segmented tabs (`--dsw-alias-bg-module-platform`, `--dsw-radius-lg`). The body strictly maintains a two-panel architecture: Panel 1 on the left is the navigator/action area (Changes list + commit box, or History commit list + changed files summary, or Stashes list), and Panel 2 on the right is the full-height Diff Preview for the selected file. Below 900 pixels the panel switches to a compact layout: the list and diff take turns at full width, and a back control returns to the list. The split diff stays the default; the unified diff is one click away. The normal right pane is a preview at this width, and the fullscreen right panel gives the split its intended width. The wide and compact layout preferences are stored separately.

The diff toolbar carries two arrows and the count of changes in the file, `2/5`. The arrows move to the previous or next change and align both panes on the same row. The count follows manual scrolling. In unified view the arrows move the single pane. Every icon-only control sets `title` to its accessible name, so the native tooltip and the accessibility tree show the same text.

In History, selecting a commit automatically selects the first changed file and loads its diff in the preview panel. Root and orphan commits diff cleanly against an empty parent tree. Commit hash parsing in `git log` output strips record newlines so selecting any commit in the list resolves reliably without invalid-commit errors.

Ticking Amend asks the host for the last commit's full message and puts it in the field, ready to edit. Unticking puts back the draft the field held when it was ticked, as long as the field still holds the loaded message; a message edited under Amend stays.

The sparkle button in the commit row opens two AI actions. **Write a commit message** fills the message field. **Create a branch and commit** fills it and opens the branch dialog with the generated name. The host sends the staged patch and the last five subjects to `ctx.llm` with the provider and model from `agentDefaultModel.currentSelection()`. The reply is cleaned to one `type(scope): summary` line. Nothing is sent unless the user clicks one of the rows.

Each file row has one hover action, `+` to stage or `−` to unstage. Each section header carries one icon for the whole section: `+` on Unstaged and `−` on Staged, with the tooltip `Stage all` or `Unstage all`. Both send one request with every path in the section. Conflicted files are never included. A rename also sends its original path, so one action never leaves half of a rename staged. The action is disabled while another file operation runs.

The Changes list also supports multi-select. Cmd-click on macOS, Ctrl-click elsewhere, or Ctrl/Cmd+Space toggles a file; Shift-click or Shift+Space selects the filtered range in one section; a plain click collapses to one file. Changing the filter clears the batch. At two or more files a bar above the list shows the count and offers Stage, Unstage, Discard, and Clear. Stage and Unstage send one request with `entryPaths`, Discard sends one request with the unique entry paths and `confirm: true`. A successful action clears the batch and closes the diff. Conflicted files never join a batch, and a modified click on one is ignored. In the compact layout a modified click sets a batch mode that keeps the list mounted, so the bar stays reachable; a plain click returns to the diff. The row and section controls and the diff trash control keep their single-file behavior.

## Architecture

The browser never runs Git. It calls `ctx.connection.rpc.call('/git-rpc', endpoint, payload)`. The host registers a prefix route on `ctx.webServer` and admits the request through `ctx.connection.admit`, so the same signed browser cookie protects Git data. Only an owner Peer reaches a handler.

The host resolves the workspace from `ctx.workspaceRegistry.get(workspaceId)`. The first `status` call discovers repositories: the workspace root if it is inside a repository, plus repositories up to two levels below, skipping `node_modules` and hidden directories and stopping at 40. The client picks one, stores it per workspace, and sends its absolute root as `repo` on every later call. The host resolves that root with `git rev-parse --show-toplevel` and rejects a relative path or a root outside the workspace, so a stale or forged root cannot reach another repository. The repository that encloses the workspace is the one exception; a workspace subdirectory still shows its repository. Git runs through `ctx.subprocess` with an argv array, no shell, `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, `GIT_OPTIONAL_LOCKS=0`, and a wall clock. Local commands time out after 30 seconds, network commands after 180 seconds.

Every write returns a fresh status snapshot. The client renders only from that snapshot, then reloads the current diff.

## Diff model

- Unstaged compares the index to the working tree. Labels are `Staged` and `Local`. Each block has two arrows. The left arrow stages the local block. The right arrow replaces the local block with the staged version and asks for confirmation first.
- Staged compares `HEAD` to the index. Labels are `HEAD` and `Staged`. Each block has one right arrow, which unstages the block.
- The full file is read on both sides. Unchanged lines are ordinary rows. Nothing is collapsed.
- Git computes the hunk boundaries with `-U0`; the host expands them into full-file rows and pairs removed and added lines inside each hunk.
- A block write rebuilds the index blob from the exact versions the diff came from, then uses `git hash-object -w` and `git update-index --cacheinfo`. The request carries the hashes of both sides, so a stale file is rejected instead of overwritten.
- Binary files show a size delta and no block controls.
- Conflict files show the working tree text with the markers highlighted, plus `Accept ours` and `Accept theirs`. Committing is blocked while any conflict remains.

## Endpoints

| Endpoint | Payload | Result |
| --- | --- | --- |
| `status` | `workspaceId`, optional `repo` | Status snapshot, the repository list, or `repo: false` |
| `init` | `workspaceId` | Status after `git init`, plus the repository list |
| `diff` | `workspaceId`, `repo`, `path`, `side`, optional `commit`, `parent` | Full-file diff |
| `stage`, `unstage` | `workspaceId`, `repo`, `paths` | Status |
| `discard` | `workspaceId`, `repo`, `paths`, `confirm` | Status; tracked files return to `HEAD`, untracked files are deleted |
| `applyBlocks` | `workspaceId`, `repo`, `path`, `side`, `blocks`, `baseHash`, `targetHash`, `confirm` | Status |
| `commit` | `workspaceId`, `repo`, `message`, `amend`, `noVerify` | Hash, output, status; `--no-verify` when `noVerify` is true |
| `createBranch` | `workspaceId`, `repo`, `name` | Output, status |
| `createBranchAndCommit` | `workspaceId`, `repo`, `name`, `message`, `noVerify` | Hash, output, status; the commit passes `--no-verify` when asked |
| `push`, `pull`, `fetch` | `workspaceId`, `repo` | Output, status; `pull` adds `autoStash` (`restored` or `conflict`) when it carried local changes |
| `log` | `workspaceId`, `repo` | Up to 100 commits |
| `commitDetail` | `workspaceId`, `repo`, `hash` | Commit and changed files |
| `headMessage` | `workspaceId`, `repo` | The full message of the last commit |
| `undoCommit` | `workspaceId`, `repo`, `hash` | Soft reset to the parent; the undone message and status |
| `revertCommit` | `workspaceId`, `repo`, `hash` | Staged inverse change, message, and status; `conflicted` when the revert stops |
| `cherryPickCommit` | `workspaceId`, `repo`, `hash` | New commit hash, output, status |
| `resetToCommit` | `workspaceId`, `repo`, `hash`, `mode`, `confirm` | Output and status |
| `branches` | `workspaceId`, `repo` | Local and remote branches |
| `checkout` | `workspaceId`, `repo`, `branch`, `remote` | Output, status |
| `deleteBranch` | `workspaceId`, `repo`, `branch`, `force`, `confirm` | Output, status; `git branch -d`, or `-D` with `force` |
| `stashList`, `stashPush`, `stashApply`, `stashDrop` | Selection | Stashes and status |
| `resolve` | `workspaceId`, `repo`, `path`, `side` | Status |
| `aiMessage` | `workspaceId`, `repo`, `sessionId`, optional `model: { provider, model }`, optional `instruction` | `{ message, provider, model }`, where `message` is a title plus an optional body; `sessionId` reaches the model service as a routing field |
| `preferences` | none, no workspace needed | `{ instruction, groups: [{ id, label, models: [{ id, name }] }] }` |

## Verified

Host core, against a temporary repository:

- Status groups, counts, untracked line counts.
- Full-file rows and two blocks for a modified plus added line.
- Stage one unstaged block, verify the index blob, leave the other block in Unstaged.
- Unstage the staged block, verify the index returns to `HEAD`.
- Revert one block with a required confirmation, verify the working tree.
- Commit, log, commit detail, branch and commit.
- Stash with a path, list, apply.
- Merge conflict, conflict diff, resolve ours, clear the conflict group.

The same run reported `git core: all checks passed`.

Add and delete block cases:

- A deleted file staged by its block removes the index entry instead of writing an empty file.
- An untracked file staged by its block keeps the trailing newline and writes the exact blob.
- A staged new file unstaged by its block removes the index entry and returns to Untracked.

The run reported `add/delete block cases passed`.

Full RPC to Git test:

- The real `src/host/lib/rpc.ts` and `src/host/lib/http.ts` stack served status, diff, block stage, untracked stage, commit, and log against a temporary repository.
- A `../etc/passwd` path returned `git/invalid-path`.

The run reported `e2e host channel: all checks passed`.

Review regression cases:

- Unstage before the first commit.
- Unstage a staged whole-file deletion and keep the trailing newline.
- List files inside an untracked directory with `-uall`.
- Preserve the executable bit when staging an untracked file by block.
- Refuse block actions on an untracked symlink and on a non-UTF-8 file.
- Refuse block actions on a rename.

The run reported `review regression cases passed`.

Commit hooks, against a temporary repository:

- A failing pre-commit hook refused a normal commit and left the staged change in place.
- Skip hooks committed through the failing hook.
- Branch and commit passed skip hooks through.

The run reported three passing cases in `tests/commit.test.mjs`.

Not verified live: the two Skip hooks checkboxes. The panel was not rendered in this session.

Amend prefill, against a temporary repository and the client bundle:

- The last commit message reads back with its body.
- Ticking Amend fills the field from `headMessage`; an edit made under Amend survives unticking, and unticking without an edit restores the draft.

The run reported one passing host case in `tests/commit.test.mjs` and one client case in `tests/client.test.mjs`. Seen in the running Web GUI: ticking Amend filled the box with the last commit's title and body, the loaded text was editable, and unticking put the typed draft back.

Pull auto-stash, against local remote repositories:

- A blocked tracked change is stashed, the pull fast-forwards, and the stash pops with the index intact.
- A change the update does not touch creates no stash.
- An untracked file the update would overwrite is stashed and kept when the pop cannot restore it.
- A conflicting pop keeps the stash and returns `autoStash: 'conflict'`.
- A failed retry restores the temporary stash and reports the pull error.
- A failed retry and a failed restore keep the stash and name it in the error.
- A mixed tracked and untracked stash restores the tracked part and keeps the whole stash.
- A stash created while the pull runs is never popped.
- A divergent pull leaves the working tree and the stash list unchanged.

The run reported nine passing cases in `tests/pull.test.mjs`.

Not verified live: the switch to Changes and the persistent conflict notice. The panel was not rendered in this session; the host result is covered by the tests.

Discard, against temporary repositories:

- A modified tracked file returns to `HEAD`.
- A file with staged and unstaged changes loses both.
- A staged rename returns the old path and removes the new one.
- An untracked file is deleted, and a literal `*` in the name does not widen the delete.
- A missing confirmation is refused.
- A repository without a commit removes the staged file from the index and disk.
- A staged new file in a repository with a commit is deleted.
- A merge in progress refuses the discard.
- An untracked nested repository is left in place and reported.
- Selecting an untracked path that reuses a rename's old path leaves the rename alone.
- A rename whose old path holds another file is refused.

The run reported eleven passing cases in `tests/discard.test.mjs`.

Not verified live: the trash control and its confirmation dialog. The panel was not rendered in this session; the host path is covered by the tests.

HTTP envelope test:

- Authenticated owner call returns the expected `server-response`.
- Non-owner call returns `git/forbidden`.
- Method mismatch returns 400, wrong method returns 405.

The run reported `http route: all checks passed`.

Multi-repository and branch run:

- A workspace with sibling `alpha` and `beta` repositories discovered both, each with its own changes and branch.
- The selected root resolved to itself. `/etc`, a file path, and a repository outside the workspace were rejected.
- A branch was created from `HEAD` with nothing staged, and a remote branch checkout created a local tracking branch.
- The repository list was sorted with the workspace root first.

The run reported `multi-repo: all checks passed`.

A rename probe used `git mv` in a temporary repository:

- Status reported the staged rename with its original path.
- Unstaging both paths returned the change to the working tree.
- Staging both paths restored the rename, with no half-staged file left over.

The run reported `rename stage all and unstage all checks passed`.

Client bundle, using the real `client.js` and React 19 in Chromium:

- The tab type `dsh-git` with kind `git` registers, with one guide entry.
- The body and title register under `sidebar.right.pane.tab` and `sidebar.right.pane.tab.title`.
- File list, conflict, staged and unstaged groups render.
- Staged diff has one arrow per block. Unstaged diff has two.
- Stage, revert with confirmation, resolve, commit, branch default name, checkout confirmation, log, log diff, stash, and light theme run without console errors.
- A 620-pixel run uses the compact layout: horizontal mode bar, list and diff take turns, back control returns, split default. A 1280-pixel run uses the split diff.
- The repository picker lists two repositories, selecting the second scopes the branch chip, and the panel requests the second root.
- A workspace with no repository shows Initialize, and the click loads the panel.
- The branch menu has a search field and a New branch row. Creating `feature/new` checks it out without a commit.
- Stage all sends one request with every unstaged path, and Unstage all returns them in one request. Conflicted files stay out of both.
- The Git tab opens on demand from the Start guide or tab strip, without automatic opening on session start.
- Previous and next change move the panes to the expected rows, the count updates, and the arrows disable at the first and last change. The same holds in unified view.
- Icon-only controls carry a `title` that matches their accessible name.

The navigation run reported `change navigation and tooltip checks passed`.

A model stub exercised the AI path in a temporary repository:

- `aiMessage` returned one cleaned line from the staged patch, with the patch and recent subjects in the prompt.
- A context without `llm` or without a selected model failed with `git/ai-unavailable`.
- An empty index failed with `git/nothing-staged`. A blank reply failed with `git/ai-empty`, and a provider error surfaced its message.

The run reported `ai commit message checks passed`. The client suite reported `ai commit actions checks passed` for the menu rows, the filled field, and the branch dialog payload.

The run reported `slot records [{"name":"sidebar.right.pane.tab","key":"dsh-git"},{"name":"sidebar.right.pane.tab.title","key":"dsh-git"}]` and `errors []`.

Not verified live: the running app was booted before the rename and this change, so it still serves the old bundle. Restart the app once to load `dsh-git-desk` 0.12.0. The live auto-open after that restart is the remaining check; the harness covers the same effect with a stub service.

## Known limits

- Hunk-level stash is file-level only. The stash dialog selects files.
- AI actions use the Composer model unless the Git settings page stores an override. A deployment without the `llm` service or without a selected model shows the host error in the banner.
- The model override and the commit instructions are stored in this browser (`dsh-git.preferences.v1`), not in the profile, so they do not follow the user to another machine.
- The list and diff divider is also per browser (`dsh-git.split`). It clamps itself when the panel narrows, so a stored 720px becomes 620px at the 900px compact breakpoint. The drag writes the column width without a React render and commits once on release, because the diff renders the whole file.
- The commit instruction replaces only the style paragraph of the prompt. The reply keeps a one-line `type(scope): summary` title because the log reads the first line; the body under it is kept and passed to `git commit -F -`.
- The AI action sends up to 60,000 characters of the staged patch. Larger patches are truncated before the call.
- Commit messages and branch names are not generated by a model. The branch name is prefilled from the message or the first staged file.
- Conflict resolution is whole-side (`ours` or `theirs`) plus the working tree marker view. There is no three-pane merge editor.
- Block arrows are hidden on a rename and the host refuses a block write for one. The file-level stage and unstage buttons handle a rename. The staged diff of a rename still reads the new path, so an unchanged rename can look like a whole-file addition.
- CRLF and filter attributes are not normalized during block writes. A repository with `core.autocrlf` can produce a stale-block error instead of a corrupt write.
- A symlink, a non-UTF-8 text file, or a text file larger than 5 MB is treated as binary. The file-level stage and unstage buttons work; block actions refuse.
- An aborted browser request does not cancel the host Git process. Local reads finish on their own; network commands have their own timeout.
- The log graph draws one lane per commit and vertical rails. Merge diagonals are not drawn.
- Diffs above 2,000 rows are not virtualized. Full-file rendering is the priority; very large files may take longer than the 100 ms target.
- Amend requires a staged change because the host enforces the same staged-file rule for every commit.
- Repository discovery scans two levels below the workspace, skips `node_modules` and hidden directories, and stops at 40. A repository deeper than that needs a narrower workspace.
- Initializing at the workspace root while repositories exist is offered only behind a warning: the nested repositories become untracked folders.
- A per-session `workingDirectory` override or a DSH worktree outside the workspace is not followed.
- History actions refuse a merge, rebase, revert, or cherry-pick in progress. A revert is left pending until it is committed, so the History menu stays blocked until the user commits or aborts that revert outside the panel. The panel does not yet offer Continue or Abort for a cherry-pick or a revert.
- Undo is limited to HEAD. Revert and cherry-pick refuse merge commits. There is no drop, squash, fixup, edit-message, tag, or per-file revert, and no interactive rebase.
- Status is polled every 8 seconds while the panel is visible, plus after every write and on window focus. There is no Host filesystem watch.
- Pull is fast-forward only. When the stashed changes cannot be restored cleanly, the stash is kept instead of guessing a merge. When an untracked file would be overwritten, every untracked file joins the stash so the pull can proceed; an untracked collision keeps its local content in the stash while the checked-out version stays in the working tree.
- Discard has no local undo. It is refused for a conflicted file, while a merge, rebase, revert, or cherry-pick is in progress, and for a rename whose old path holds another file. An untracked nested repository is not deleted; the error asks for its removal outside the panel.
- Skip hooks is off by default, is not persisted, and only bypasses `pre-commit` and `commit-msg` through `--no-verify`. Other hooks are unaffected.
- A pull's temporary stash is popped only when `refs/stash` still matches the hash saved after stashing. A stash created during a slow pull stays untouched; after a failed retry the pull throws, and after a successful retry it keeps the stash and returns `autoStash: 'conflict'`. A mixed tracked and untracked stash restores the tracked part before the untracked collision keeps the whole stash.

## Verified, 0.16.0 preferences and key bindings

- `npm run typecheck` and `npm run build` passed.
- `npx impeccable detect --json client.js` returned `[]`.
- A key scan read both locale dictionaries: 190 keys each, no missing key, and every `t('...')` literal in `client.js` is defined. `diff.staged` is duplicated in both dictionaries from an earlier release; the copies hold the same text.
- A scratch script against `src/host/lib/ai.ts` with a stub context passed five checks: the Composer model is used with no override, a missing model is refused, an explicit pair overrides the Composer selection, an instruction replaces the style paragraph while the format rules stay, and `preferences` groups providers and skips one that refuses `listModels`.
- `cleanMessage` was checked on a plain title, a title with a body, a fenced reply with a `Commit message:` label, runs of blank lines, a missing title, and a reply longer than the 2,000 character cap.

Not verified live: the settings section and the shortcut recorder were not seen in the running page. This session has no window capture, so the placement of the section, the select rendering, and the recorded binding need one look after a page reload.

## Verified, 0.16.0 panel toggle

`sidebarRight.hide` is a no-op once the column is collapsed, while `sidebarRight.active()` still reports the tab that was hidden. The toggle therefore tests `isExpanded()` before it hides; otherwise the second press did nothing. A stub check drove the toggle open, closed, and open again against a fake sidebar.

## Verified, 0.17.0 divider

- A stub run against `client.js` extracted the split store: the default is 320, a write persists, a repeated value does not notify, the minimum is 220, a wide value survives for a wide panel, and a non-numeric value falls back to the default.
- `node --check client.js` passed and `npx impeccable detect --json client.js` returned `[]`.

Not verified live: dragging the divider, the arrow-key step, the reset, and the auto-growing commit field. The panel was not rendered in this session. The field writes `height:auto`, measures `scrollHeight` plus its border, and applies `min(content, 45% of the panel height)` with `overflow-y` set to match; the empty field stays at its CSS `min-height`.

## Verified, 0.18.0 history commit actions

Host rules, against a temporary repository, through the real `src/host/lib/git.ts` functions and a local Git runtime. The run reported `32 passed, 0 failed`. It covered:

- Undo moves HEAD to the parent, keeps the message, leaves the change staged, and reports no pending operation.
- Undo refuses a pending revert, a detached HEAD, the first commit, and a pushed HEAD, while accepting a local-only commit and restoring its change staged.
- Revert stages the inverse change, generates `Revert "<subject>"` with the commit line, reports `reverting: true`, and refuses a dirty index, a merge commit, and a second history action while pending.
- Committing the generated message finishes the revert and clears `reverting`.
- Cherry-pick commits immediately, returns the new head, refuses an applied commit and a merge commit, aborts a conflicting pick, and leaves the branch, the working tree, and the sequencer state unchanged after the abort.
- Reset soft leaves the change staged, hard discards it, an unknown mode and a missing confirmation are refused, and a detached HEAD is refused.
- `commitDetail` still reads a merge commit with two parents.

Client menu logic, extracted from `client.js` with stubbed translations: `25 passed, 0 failed`. It covered every availability reason: detached, not HEAD, no parent, pushed, merge, contained, staged, conflicted, operation in progress, and a missing snapshot.

Component render, using `CommitActionsMenu` and `ResetDialog` extracted from `client.js` under React server rendering with the real EN strings: `12 passed, 0 failed`. The menu renders all five rows, the hash and subject, disabled rows with their reason, and the busy state. The reset dialog renders all three modes, the soft hint, the target hash, and an inline error, and hides the hard warning until Hard is selected.

A module smoke test loaded `client.js` with a stubbed loader and React and applied the plugin. The five slot registrations appeared, and the module reported `client module loads and registers`.

Static checks: `npm run typecheck` passed over both projects, and `npm run build` produced `dist/` and `client.js`. The stylesheet balanced 318 braces over 39,574 characters. Both locale dictionaries hold 231 keys with no miss, and every literal `t('...')` key resolves. `npx impeccable detect --json client.js` returned `[]`.

Not verified live: the menu, the confirms, the reset dialog, and the switch to Changes with a filled message. The running page still serves the bundle from before this change, and this session did not render the panel.

## Open the tab

1. Reload the window once. In the desktop app, `Ctrl+R` reloads the current page. Use a hard reload if the old sidebar entry is still visible.
2. The tab opens when a session starts. It is closeable for that session; the Start guide card and the tab strip's add control open it again.
3. The first open discovers the repositories under the session's workspace. Pick one in the header if there is more than one. With none, the panel offers Initialize.

## Verified, 0.18.1 open in editor

The diff header now carries an Open in editor button. It builds the file address with `fileAddressFor`, the same helper as the harness workspace-path util, and calls `ctx.sidebarRight.openResource(address, { params: { line } })`. The line is the working-tree line of the first change in the diff. The History diff and per-line buttons are not included.

Static checks: `node --check client.js` passed. The diff renders the button only when the view is not binary and the caller passed an open callback; the History call site passes none.

Live verification, 2026-11-10: with `client.js` selected in Changes, the button opened a new editor tab at line 11, the first change, with the landing band. The first version of the patch read `repoRoot` inside `ChangesView`, where it is not defined, and the click threw. The handler now lives in `GitPanel` as `openInEditor` and reaches `DiffView` through `ChangesView` as the `onOpen` prop. The address is built from `repoRoot` and the Session working directory, which are both in `GitPanel` scope.

## Verified, 0.19.0 TypeScript port

Both halves moved to strict TypeScript with no behavior change. `src/host/` compiles to `dist/` and `src/client/` is bundled to `client.js`; the wire shapes live in `src/contract.ts`. `npm run typecheck` reports no errors over either project, `npm test` passes five tests (host entry contract, one prefix route, bundle exports, tab type and slot registrations with four commands, and a jsdom render of the panel root), and the profile resolves the package to `dist/host/index.js` with the expected four injected services. The port also removed two latent defects: a duplicate `diff.staged` key in both dictionaries, and reads of a per-commit-file `status` field the host never sends.

## Verified, 0.23.0 multi-select batch actions

Batch selection lives in `ChangesView` as a set of `side` plus NUL plus path keys, a range anchor, and a `batchMode` flag. `batchMode` keeps the list mounted in the compact layout, so a modified click does not replace it with the diff. `activate` ignores modifier clicks on conflicts, and the cleanup effect drops only the keys the status snapshot no longer holds. The parent `GitPanel` owns the requests: `batchToggle` sends `stage` or `unstage` with every selected path and returns success, and `discardMany` sends one `discard` with the unique paths and `confirm: true`. A successful action clears the batch and the open diff, and the row focus moves to the first file. Changing the filter clears the batch. Keyboard gestures use the same `activate` path: Enter or Space is a plain click, Ctrl/Cmd+Space toggles, and Shift+Space extends the range.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 147,960 bytes, and `npm test` reports 47 tests passing, 0 failing. The eight new cases in `tests/client.test.mjs` cover the second pick opening the bar, Shift range selection with a filter reset, Stage and Unstage payloads and post-action cleanup (including a rename), the batch discard confirmation with a conflict click keeping the picks, the bar naming and disabled states, compact mode with a stubbed `ResizeObserver`, and Ctrl+Space keyboard toggling. The running page was not exercised, because the installed profile is a copy and needs a rebuild plus a window reload.

## Verified, 0.26.0 change marks

The diff scroll area draws a change rail. `collectMarks` groups consecutive changed display lines into one mark each. `SplitDiff` passes one tone per diff row and looks the block up by its start row; `UnifiedDiff` passes one tone per rendered line, so a modified row's two lines form one tick. `ChangeMarks` positions each tick by a percentage of the display line count and gives it a 2px floor. The rail is an absolutely positioned 8px sibling of the scroller, so it takes no layout width and no pointer events.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 185,888 bytes, and `npm test` reports 91 tests passing, 0 failing, 40 of them client cases. The four new cases assert the split rail's parent and the three ticks' classes, tops, heights, and 2px floor; the unified mapping of the modified row across two lines; that the three color rules read `--dsw-*` variables and hold no literal color; and that a diff with no blocks draws no rail, with the conflict and binary assertions added to the existing token case. A harness page loaded the built bundle with the host theme tokens extracted from `app.asar`: a 259-line diff drew three ticks at 1,040 and 560 pixels in split view, and the unified view at 380 pixels drew a 5.7px modified tick and 2.9px one-line ticks. Dragging the scrollbar thumb under the rail moved the scroll position from 720 to 2,411, so the rail does not block the scrollbar. The live sidebar was not opened; the running web surface needs the launcher's token.

## Verified, 0.27.0 branch delete

`deleteBranch` in `src/host/lib/git.ts` deletes one local branch. It reads a fresh status, refuses the current branch, a branch another worktree holds, and any delete while a merge, rebase, revert, or cherry-pick is running, and it requires `confirm: true`. A safe delete runs `git branch -d`; when Git reports the branch is not fully merged the host returns `git/branch-unmerged` instead of force deleting, and the client's second confirmation sends `force: true`, which runs `git branch -D`. The branch actions pane adds Delete below Rebase for local branches only.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 188,105 bytes, and the four host cases in `tests/branches.test.mjs` and the three client cases in `tests/client.test.mjs` pass. The full `npm test` run reports 95 of 98 passing: AC-080 and AC-081 are timing-dependent and pass when the client file runs alone, and AC-098 fails the same way on the 0.26.0 bundle, so it predates this change. The live sidebar was not exercised, because the running host loaded before the endpoint existed and needs an app restart.

## Verified, 0.28.0 panel open

The panel keeps its last snapshot, repository list, and checkout in a module-level cache keyed by workspace and Session working directory. A remount paints that state, skips the discovery request, and refreshes in the background; a status answer enters the cache only for the view key it was read for, so a cd cannot reuse the previous checkout's answer. The discovery response is applied directly, so the second status request at the target repository is gone, and the 8-second poll and focus refresh run only while the tab is visible. The host starts status, both numstat reads, and one `rev-parse --git-path` in one wave, replaces four `rev-parse --verify` processes with file stats, starts the Session checkout, repository list, and workspace root together, and reads candidate Git directories four at a time.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 188,940 bytes, and `npm test` reports 99 tests passing, 0 failing. The new client case reopens the panel with the status delayed and asserts the cached row is on screen before the refresh answers and that the reopen sends one status request with no discovery. A live Playwright run against the running Web GUI measured a first open of 3.59 s before the client change (two status requests, 2.2 s and 1.27 s) and 2.46 s after it (one request); closing the Git tab and opening it again painted the 12-row list in 109 ms with no request at paint, while the refresh request (1.39 s) was still running. The host half needs an app restart to load, so the host-wave numbers come from a benchmark of the built `dist/` runtime with the measured 140 ms spawn cost: `cpl-leadr` discovery 610 ms over 10 spawns and warm status 304 ms over 5.

## Verified, 0.29.0 diff switching

A file diff now reads the two blobs and the zero-context patch in one wave; previously the patch started only after both blobs resolved, so a file cost three Git commands in a row. The client keeps up to twelve viewed diffs, each at most 12,000 lines, keyed by workspace, checkout, side, path, write generation, and the file's status entry. Selecting a stored diff paints it immediately and sends one revalidation; a stage, unstage, discard, or stash increments the write generation, so the next selection reads fresh content.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 190,325 bytes, and `npm test` reports 102 tests passing, 0 failing. The new client case delays the diff response and asserts a revisit paints the stored diff before that response arrives and sends exactly one revalidation. A live Playwright run against the running Web GUI measured diff requests of 528 to 857 ms before the change with three commands in a row; after the host reload, a revisit painted with no completed request (192 ms for a 26-line diff and 503 ms for 612 lines, both including the click), while a first view of a 1,622-line file spent 1.07 s in the request and about 1.7 s rendering under heavy load. The host half was reloaded through `plugin_manager`; the client half needs a window reload.

## Verified, 0.30.0 Git conversation view

Git is now a `conversation.view` entry beside Chat and Trajectory, so the same panel opens full width in the session column without the right sidebar. The sidebar tab, its title, the session header button, and the Start-guide card are unchanged. The view renders the shared `GitPanel` with `surface: 'view'`, which marks its root `.gitp-root.is-view` and adds `data-conversation-composer-overlay`, the marker the conversation shell reads to give the view the whole column and float the composer over it. A stylesheet rule then hides that composer while the view is mounted: `[data-conversation-scroll]:has(.gitp-root.is-view) > [data-composer-seat]{display:none}`. The seat stays mounted, so a draft typed in Chat survives the switch and returns with it, and its ResizeObserver publishes a zero height, which collapses the view's clearance to 8px. The view polls only while it is the selected tab; switching away unmounts it. Because both surfaces can be mounted, each publishes its own `PanelBridge` into a module-scope map and a command uses the first visible entry; an unmount removes only its own entry.

Verification: `npm run typecheck` reports no errors, `npm run build` writes `client.js` at 191,583 bytes, and `npm test` reports 104 tests passing, 0 failing. Two new client cases render the registered view and assert the view surface markers, and mount both surfaces, unmount the sidebar body, then assert the command still resolves against the view and only reports unbound after the view unmounts. A live Playwright run against the running Web GUI showed the tab strip as Chat, Trajectory, Git; on the Git tab the seat computed `display: none`, the panel filled 824px with 8px of clearance, and selecting `src/client/main.ts` drew its diff; Trajectory and Chat kept the 135px composer; a typed draft came back unchanged after Git and Chat; the 8-second poll sent no request while Chat was selected; and no page errors were raised.

## Verified, 0.31.0 built-in Git rows disabled

The package's own `cordis.patch.yml` now carries the insert for this bundle plus a `disabled: true` patch for every Harness row that provides its own Git surface or Git action: `worktree`, `tool-worktree`, `forge`, `forge-github`, `forge-session`, and `forge-panel` from the experimental forge bundle. Each target also carries the package name it expects, so a row with a different name is not silently disabled. Nothing in the profile is edited by hand: the patch travels with the bundle and composes when the plugin is installed.

`workspace-changes` is deliberately not disabled. `ui-deliverables` injects the `workspaceChanges` service, so a first attempt that disabled it left `ui-deliverables` pending with the warning `pending (waiting for service: workspaceChanges)` and stopped the file-deliverable cards, which are not a Git feature. The row only records the per-turn changed-files summary that card reads.

The disables depend on layer order. A bundle patch targets rows that exist in an earlier layer, so the disable lands only when this bundle's layer composes after the target bundle's. `dsh plugin add` appends a bundle to `dsh.profile.bundles`, so a normal install composes this layer last and the disables apply. A profile that adds the forge bundle after this plugin keeps those rows and the loader logs a warning that the target was not found.

Verification: `dsh --profile web --dump-config` composed the profile in a fresh process after the patch. The dump reports `# == @deepseek-ai/dsh-experimental-forge-bundle, patched by dsh-git-desk` above the worktree and forge rows, each followed by `disabled: true`, and `workspace-changes` is listed without one; the composition printed no warning naming these targets. The only warnings were the two that predate this change (`better-sidebar` and `computer-use-cua-driver-native` in the profile patch). The live application was then recomposed with `plugin_manager` `set_plugin` for `include:dsh-git-desk` at its current state: the profile write was a no-op, `application` was `applied` with no warnings, the forge and worktree rows read `enabled: false`, and `ui-deliverables` returned to `active`. A fresh page against the running Web GUI showed the New Session row without the branch text or worktree checkbox. The already open page keeps its earlier client bundle until the window reloads. `npm run typecheck`, `npm run build`, and `npm test` (104 passing) are unaffected because the patch is composition metadata, not code.
