# Migration to upstream 2.x
Branch `migrate-v2`, based on upstream `v2.2.5`. Replaces the 1.x-based line (`main`, upstream 1.19.5).
## Why
Zen rejects the 1.19.5-based Rig client for free models ("This version of OpenCode Desktop no longer supports free models"). Official Desktop 2.2.5 works with the same models, so the fork moves to 2.x.
## Method
Port the fork's changes onto 2.2.5 rather than merging ~5,900 upstream commits. Worklist = `git diff v1.19.5 HEAD` on `main` (fork-only changes), excluding `bun.lock` and i18n. i18n locale additions are handled last.
## Experiment result (verified)
A Desktop built from this branch (clean port applied) with the bundled CLI built as `OPENCODE_VERSION=2.2.5 OPENCODE_CHANNEL=latest` (User-Agent `opencode/latest/2.2.5/desktop`) gets free models. It was run as `OpenCode Beta` (`OPENCODE_CHANNEL=beta` for the desktop build) so it shared nothing with the official app. A first attempt under the prod channel was invalid: it shared bundle ID `ai.opencode.desktop` and the cached CLI folder with the official app.

## Identity (done, verified in a prod build)
- **User-Agent / version:** `packages/cli/script/build.ts` bakes `upstreamBase` (root `package.json`, via `Script.upstreamVersion`) as the CLI's version and `latest` as its channel, in the executable, the `package.json` the desktop reads, and the binary's default User-Agent. No env vars needed. The bundled CLI prints `opencode v2.2.5`; `opencode-cli.version` matches.
- **Rig version:** root and desktop `package.json` are `0.3.3` (above the 1.x-based 0.2.32, for the updater).
- **Bundle ID / name:** prod is `ai.opencode.desktop.rig` / "OpenCode Rig" (`electron-builder.config.ts`, `src/main/constants.ts`); dev and beta are "OpenCode Rig Dev/Beta". Linux metainfo files keep the upstream prod id. **Data moves:** Rig no longer shares `~/Library/Application Support/ai.opencode.desktop` with the official app, so Electron-side settings do not carry over (CLI data in `~/.local/share/opencode` is unaffected).
- **Update feed:** all channels use GitHub releases of `FORK_OWNER/FORK_REPO` (`packages/desktop/fork.ts`); prod is a draft until artifacts land. `script/pack.ts` now writes every publish field into `app-update.yml`.
- **CLI self-update:** the desktop sets `OPENCODE_DISABLE_AUTOUPDATE=true`, since a CLI reporting 2.2.5 would otherwise replace itself with the official release.
- **Signing:** opt-in; without Apple credentials the bundle is ad-hoc signed (`adhocSign`, run after anything that modifies the bundle). Verified with `codesign --verify --deep --strict`.
- **Updater notify mode (macOS):** Rig is ad-hoc signed, so Squirrel.Mac would reject any downloaded update. On macOS `gui-plugins/src/updater/platform.ts` reports an update as `external`, with the release page `https://github.com/<owner>/<repo>/releases/tag/v<version>` built from `owner` and `repo` in the bundled `app-update.yml` (gui-plugins cannot import `packages/desktop/fork.ts`). It downloads nothing; Download opens the page in the browser. This uses 2.x's existing `download-required` state (upstream's beta-to-stable move), so the machine is unchanged; its dialog, the titlebar pill and the settings row now use the new `notify.*` strings (English only so far), with the button reading "Download OpenCode Rig" rather than upstream's "Download OpenCode" so it is clear which app it fetches, and the menu's Check for Updates… handles it too. Windows and Linux still download and install. Revert the darwin check once releases are Developer ID signed. **Verified** in a Beta build pointed at a local feed advertising 0.3.2: it went to `download-required` with no download, and the user confirmed the prompt. Not yet seen: the native box the prod menu shows (Beta sends the menu to the in-window prompt).
- **Release workflow:** ported, see "release workflow". (`resources/opencode-usage` is superseded by the usage plugin; the DMG is ported, see below.)

## Feature: usage panel (done, verified running in the prod Rig build)
`packages/gui-plugins/src/usage` is a built-in plugin: a typed contract, a main-process reader, an always-on strip in the `window.bottom` slot and a "Toggle usage panel" command. It replaces the fork's session-page panel, the `opencode-usage` shell script and its IPC/HTTP plumbing.
- **Strip (required by the user: usage must never need the palette; confirmed in the installed app):** full width under the window content, so also on Home and under the sidebar, with the sticky header and total row. Drag the top edge to resize (120px to 60% of the window, as in the fork); drag below 90px or use the chevron to collapse to a bar with total input, output and cost; drag up or use the chevron to reopen. Height and open state live in `Store.global`. Windows under 768px keep the bar. It cannot be hidden entirely. Desktop only: the web client has no main process, so nothing renders. It reads every 30 s (about 0.2 s warm on this machine's 3.4 GB database) and skips the read while the window is hidden. The chunk preloads in setup, since the strip shows at startup.
- **Data:** assistant messages live in two tables. 2.x copies the old `message` rows into `session_message` under the same ids, and 419 old messages exist only in the old table, so the query reads both and counts each id once (verified on this machine: 10,354 distinct ids, equal to the report's message total).
- **Per-channel databases:** like the fork, it sums every `opencode*.db` beside the main one.
- **Not ported:** the browser-client `/usage` HTTP route (the 2.x web client has no equivalent plugin host call yet); the fork's text-table parsing (the query returns JSON).
- **Lesson:** `ctx.use(contract)()` is `pending` until main is up; read it reactively, never once at mount.
- **Needs the `sqlite3` binary** on PATH (present on macOS).

## Feature: projectless sessions (done, verified running in the prod Rig build)
A "No project" row in the new-session location dialog (`new-session/location/dialog.tsx`, `new-session/project/{controller,selector}.tsx`) opens `~/no-project-chats` through the same `projects.add` + `selectProject` path as "Add project".
- **Why that folder:** it is where all 31 of the user's projectless sessions already ran (server project `global`). The fork's scratch folder (`~/.local/share/opencode/scratch`) was empty, and following it would need a protocol change plus a client regeneration.
- **Home directory:** read from the server's path info (`sync.data.path.home`), so it follows a remote server's home.
- **Folder must exist:** the renderer has no mkdir API. If the folder is missing, the add shows the server's error toast. It exists on this machine.
- **Strings:** `session.new.project.none` and `.none.hint` in `en.ts` only; other locales fall back to English.
- **Not ported:** the fork's `scratch-project.ts` label registry and `core/src/global.ts` scratch path.

## Feature: model selector (built and installed in the prod Rig build; confirmed on screen by the user)
2.x already had collapsible provider groups (`ProviderModelGroup`), always-listed free models (`freeSet`) and a capability flyout (`details.tsx`), so only three things were ported.
- **Capability chips:** `providers/models/capabilities.ts` (pure tags) and `capability-badges.tsx` add a compact context size plus Reasoning, Vision and Tools badges to both picker row renderers in `select-dialog.tsx`. Strings `model.tag.{reasoning,vision,tools}` are in `en.ts` only. The fork's width change and `formatContextLimit` were not needed.
- **Default model:** `fallbackModels` in `providers/models/models.tsx` replaces the two "first model of first connected provider" fallbacks (`composer/selection.ts`, `providers/models/selection.tsx`). It prefers `opencode/deepseek-v4.1-flash-free`, then `glm-5.3-flash-free`. The fork's LongCat default was dropped: LongCat no longer works. It only applies with no configured or recent model, so existing history still wins.
- **Manage Models starts collapsed:** `providers/models/manage.tsx` keeps an `open` store; the Console group starts open.
- **Not ported:** the fork's `core/src/model-default.ts` (the app must not depend on Core), the tooltip changes, stories and the e2e spec.
- **Toggles are respected (confirmed in the installed app):** the provider switch reads on when any model is on (the fork's `.some`, first skipped here: `.every` read off while models were listed, and one click turned everything on, wiping individual choices). Favorites, Recent, cycling and the free-only picker leave out hidden models, in both `providers/models/selection.tsx` and `composer/selection.ts`. Only an explicit pick (`set(..., { recent: true })`) shows a model again; an agent switch or a cycle does not. A hidden model is no longer the default for a new session unless nothing else is left. Covered by a case in `e2e/regression/mobile-model-pickers.spec.ts`.
- **Known gaps:** a provider nested in the OpenCode Console group has a "…" menu (enable all, disable all) and no switch, so its row shows no on/off state. Free models with no saved choice default to on, so new ones appear in the picker until hidden.
- **Lesson:** the preferred model ids rot (LongCat did); missing ids are skipped, so a retired model degrades to the old fallback.

## Feature: Rig wordmark (done, confirmed by the user in the prod Rig build)
The fork put pixel "RIG" glyphs and a cursor in `wordmark-v2.tsx`, which 2.x no longer has. The new-session wordmark is a pinboard with geometry fixed to the 234×42 logo, so `RigMark` (now `@opencode/ui/rig-mark`) draws the glyphs as a separate mark under its right edge, mounted in `new-session/wordmark.tsx`.
- **Not ported:** the About page keeps the upstream "opencode" wordmark and its copyright line, which stay OpenCode's. The fork's settings footer ("OpenCode Desktop") has no 2.x counterpart.

## Feature: About OpenCode Rig page (done, viewed running in the prod Rig build)
A separate settings page below About, so upstream's About files stay untouched: the built-in plugin `gui-plugins/src/rig` adds a `SettingsPage` in the `about` group (`renderer.tsx`, `page.tsx`, `i18n/en.ts`) and is listed in `gui-plugins/src/renderer.ts`. It shows the Rig version, "Based on OpenCode <upstreamBase>", and a diff-style ledger of what differs (`+` added, `~` changed).
- **Upstream version:** `electron.vite.config.ts` defines `import.meta.env.OPENCODE_UPSTREAM_VERSION` from the root `package.json` `upstreamBase` (typed in `gui-plugins/src/env.d.ts`).
- **RIG mark:** moved to `@opencode/ui/rig-mark` (`ui/src/typography/rig-mark`) so the plugin and the new-session wordmark share it.
- **Direction:** the pixel mark is the one bold element; a ruled list, no cards, no new accent hue, host theme tokens only. The differences list is hand-written: update it when a feature lands.
- **Lesson:** the About page itself stays OpenCode's (credits, license, trademark, copyright); never brand it.

## Feature: styled DMG (done: shipped in v0.3.2)
The fork's artwork (`build/background.{png,svg}`, `make-background.py`, `DMG-ARTWORK-BRIEF.md`, `fix-dmg-background.sh`) is copied unchanged: it is already derived from the Rig brand ("the prompt is the arrow"). A shared `dmg` block in `electron-builder.config.ts` (540×380, icons at 140/400,225) is kept by the prod override.
- **Command:** `OPENCODE_CHANNEL=prod bun run dmg` in `packages/desktop` builds `dist/*.dmg` and runs the Finder fix. 2.x's `pack` only tars the `.app`, so the DMG is a separate step.
- **Verified:** the mounted volume is HFS+ with a 728-byte Finder-written alias, `.background/background.png` is a 540×380 PNG, the window bounds are 540×380, and the background renders (not grey). Label luminance 0.611 / 0.627. Light/Dark was checked in the mockup only; the system appearance was not toggled on the live window.
- **Needs Finder automation permission** for the fix script.
- **Release:** `rig-release.yml` runs the fix before anything is uploaded, see "release workflow".
- **Regression test:** `electron-builder.config.test.ts` asserts a single PNG at the window size and no `@2x` beside it.

## Feature: release workflow (done: published v0.3.2 on 2026-11-08)
Upstream's `release.yml` only runs on `anomalyco/opencode`, so `.github/workflows/rig-release.yml` (a separate name, to stay out of upstream merges) publishes Rig. It runs on a `v*.*.*` tag or by hand, on one `macos-26` job, and only on `toshon-jennings/opencode-rig`:
1. Refuses a version that fails the charset check or differs from `packages/desktop/package.json`.
2. Optional Apple signing through `vars.APPLE_SIGNING_ENABLED`, as in 1.x.
3. Builds the CLI (`bun run build --single`, `OPENCODE_CHANNEL=latest`), then the prod desktop, then `electron-builder --mac --arm64 --publish never`.
4. Runs `build/fix-dmg-background.sh`, refreshes the DMG entry in `latest-mac.yml` with `build/refresh-update-feed.py` (copied from the fork), and drops the stale DMG blockmap. electron-builder 26 has no `app-builder` binary to rebuild it, and macOS updates use the zip's.
5. Creates the tag and a draft release, uploads the DMG, zip, zip blockmap and `latest-mac.yml`, checks all four are there, then publishes it as Latest.

Uploading once at the end replaces 1.x's publish-then-reupload and its publisher race. **Desktop only:** the standalone CLI downloads are dropped, since the CLI ships inside the app (decided by the user).
- **Verified locally:** each build step in order produced a 0.3.1 `ai.opencode.desktop.rig` app with CLI 2.2.5 and a valid signature. The DMG mounts as HFS+ with `.background/background.png`. Both feed entries match `openssl` sha512 and size of the files.
- **Verified:** actionlint 1.7.12 with shellcheck reports no problems.
- **Seen by the user:** the DMG from this build shows the Rig artwork, and its labels stay readable in both Light and Dark.
- **Released:** run 42444020434 published v0.3.2 as Latest with all four files; Finder wrote the background alias on the runner (728 bytes), and the live `latest-mac.yml` reads 0.3.2.
- **Removed upstream workflows** that would act on the fork's repository: `triage-close-issues`, `triage-close-prs`, `triage-compliance-close`, `triage-contributor`, `triage-pr-standards`, `check-test` (Blacksmith runners, would queue forever), `check-bot-scope`, `check-process-daemon`, `release-process-daemon`. An upstream merge that edits them shows modify/delete conflicts; keep them deleted. Workflows guarded to `anomalyco/opencode` or triggered only by `dev`/`beta` stay.

## Feature: provider health (built and installed; tests and typecheck pass; the build was confirmed by the user, but the pill itself has not been seen because it shows only on a failing provider)
The built-in plugin `gui-plugins/src/health` adds a composer pill that appears only when the provider behind the session's latest answer is struggling (nothing is shown while it is healthy). It replaces the fork's status dots in settings and the status popover, which 2.x does not let a plugin extend.
- **Data:** none stored. The status is folded from the session's own finished assistant messages for that provider (last 30; failure = `message.error`; latency = streamed or completed minus created). The fork fed a global per-server store from `message.updated` events and had no probe in use either.
- **Rules** (`status.ts`, ported from the fork's `provider-health.ts`): one failure is degraded, two in a row are unreachable, latency over 2.5× the usual is degraded. The usual (EWMA) lives outside the 5-sample window and ignores degraded samples, so a sustained slowdown stays degraded. The fork's `source` field, dot classes and `formatProviderLatency` were dropped (the formatter is `Intl` units).
- **Tone:** warning for degraded, danger for unreachable; the popover rows show the last response, what is usual, or how many requests failed in a row.
- **Limits:** health is per session, so a new session shows nothing until it has failures. A long answer is slower than the usual and can read as degraded, as in the fork.
- **Not ported:** the fork's "provider health" palette command (2.x's settings search already reaches the provider list) and the settings/status-popover dots.
- **Also:** `gui-plugins/src/main.ts` now lists `health` and `rig` so their ids stay reserved (`rig` was missing).

## Feature: pinned context files (built; tests, typecheck and the story viewed; confirmed in the installed app)
A pinned file chip stays in the composer after a send and goes with every later prompt. Unlike the earlier features this edits upstream files, because the composer has no plugin extension point (about 50 lines): `composer/schema.ts` (optional `pinned` on `FileContextItem`, so saved drafts stay valid), `composer/editor/actions.ts` + `interaction.ts` (`togglePinned`), `composer/submit.ts` (sent context is cleared except pinned files), `composer/editor/editor.tsx` (a pin button on file chips: hover-revealed while unpinned, always shown while pinned, in the strongest icon token inverted per theme so there is no new hue), `ui/src/icons/catalog.ts` (`outline-pin`) with `plugin/src/gui/icon-name.ts` regenerated by `bun run generate` in `packages/plugin`, and `ui/src/i18n/en.ts` (`ui.promptInput.pinFile`, `.unpinFile`).
- **Scope:** plain file chips only. Line comments, notes and quotes are not pinnable: line comments live in the comment store, which is cleared on send and goes stale as the file changes.
- **Not ported:** the fork's token estimate on the chip (it came from `preview` text, which plain file chips lack in 2.x).
- **Story:** `Composer/Flow` → `PinnedContextFiles`; the dev story server was stopped afterwards. Story items need explicit `key`s, or every chip shares one.
- **Test:** `submit.test.ts` "keeps a pinned file after a send and clears the rest".
- **Merge risk:** `editor.tsx`, `submit.ts` and `schema.ts` are upstream's most edited composer files.

## Feature: review hunk staging (built; tests, typecheck and the story viewed; confirmed in the installed app)
In the Review panel's live working-tree view, a row of "Line N" chips under the file header lets you pick hunks and then "Keep selected" or "Undo selected". Keep leaves the picked hunks in the file and undoes the file's other hunks; Undo reverse-applies the picked hunks. Neither touches the git index. Both rewrite the file with no way back, so each asks once first. Confirmed by the user in the installed app against a throwaway repo (`~/projects/hunk-test`): Undo and Keep both behaved.
- **Server:** `core/src/review.ts` (`Review.Service`, registered in `core/src/instance.ts`) captures `git diff --binary HEAD` plus untracked files into revisions with server-issued file and hunk ids. The client sends only ids and `accept` or `reject`. It locks the worktree, refuses if HEAD or the diff moved since capture (`stale`) or ids repeat (`overlap`), and dry-runs `git apply --check --reverse` before writing. Schemas in `schema/src/review.ts`; endpoints `vcs.review.capture` and `vcs.review.mutate` in the existing `vcs` group (location goes in the query string as `location[directory]`).
- **UI:** `session-review-hunk-bar-v2.tsx` (+ story), rendered by `session-review-file-preview-v2.tsx`; `gui-plugins/src/review/model.ts` owns the revision query and `panel.tsx` passes it down. Chips are labelled by line because the panel's diff shows the whole file, so "Hunk N" would match nothing visible. Selection is kept by line, because the revision is recaptured (new ids) on every file change. Nothing is selected by default; the fork pre-selected every hunk.
- **Not covered:** only the live working-tree mode gets the bar (not branch or turn views, not the mobile review). Plugins do not get review (`VcsDomain` omits it, like `init`).
- **Tests:** `core/test/review.test.ts` (6, real temp git repos). Server, plugin and client suites show failures (OAuth ports, timeouts, plugin entrypoints, MCP sockets) that touch nothing here, but they were not baseline-compared against an untouched checkout.
- **Merge risk:** one-line registrations (`instance.ts`, `schema/src/index.ts`, `client/script/generate.ts`) plus the `vcs` protocol and handler files, the preview component, `session-review-v2.css`, the two plugin `vcs.ts` files and the review panel.

## Feature: upstream watcher (built; the report was run locally; the GitHub side has not run yet)
`script/upstream-scan.ts` (`bun run upstream:scan`) and `.github/workflows/upstream-scan.yml` (daily at 14:00 UTC, or run by hand) warn early when Rig falls behind. They replace the fork's scan, which failed 14 of its last 17 runs and never alerted: `gh` treated the `upstream` remote it adds as the repository and was refused (HTTP 403) creating a label on `anomalyco/opencode`. `GH_REPO` now names the fork.
- **Release lag:** upstream's newest stable `v*` tag against `upstreamBase`.
- **Merge forecast:** files changed by both Rig (`git diff v<upstreamBase> HEAD`, minus `bun.lock`) and upstream (base to latest), with the upstream commits. Worked out from git each run, so there is no watched-path list to maintain. It assumes `upstreamBase` is bumped whenever an upstream release is merged. Upstream's tags are fetched to `refs/upstream-scan/*`, never into `refs/tags`, so they cannot collide with Rig's release tags.
- **Zen canary:** one 1-token request to `deepseek-v4.1-flash-free` with the `public` key and Rig's User-Agent (`opencode/latest/<upstreamBase>/desktop`). Outcomes: served, refused ("no longer supports free models"), or unknown. **Zen checks the free-usage limit before the version**, so an exhausted quota reads as unknown, not refused.
- **Alerts:** one open `upstream-scan` issue whose body is the latest report. Body edits notify nobody, so alerts are comments: Zen newly refusing Rig (on any day), and a one-line digest on Mondays or manual runs while Rig is behind. The issue is closed once Rig is current and Zen is not refusing it.
- **Only runs from GitHub's default branch**, which is still the 1.x `main`, so the scheduled job starts once `migrate-v2` lands there. Until then, run it locally; local runs only print.
- **Verified:** the local report up to date (base 2.2.5) and behind (base temporarily set to 2.2.1). Lint clean.

## Feature: GitHub overview (built; tests, typecheck and the dev web app viewed; confirmed in the installed app)
A GitHub button at the end of the side tab strip (the `session.panel.end` slot, shown for Git projects) and an "Open GitHub overview" command open a GitHub side tab: repository name, description, stars, forks and language; local work (branch, staged, unstaged, untracked, unpushed, behind); recent commits; workflow runs; Dependabot alert counts and update PRs; open issues; open pull requests. Rows open on GitHub through `ctx.system.openExternal`.
- **Server route** (so SSH, WSL and web projects work too): `core/src/github-overview.ts` (`GithubOverview.Service`, registered in `core/src/instance.ts`), schemas in `schema/src/github-overview.ts`, endpoint `github.overview` at `GET /api/github/overview` in a new `server.github` group (`protocol/src/groups/github.ts`, `server/src/handlers/github.ts`). Client key `github`, so `client.github.overview(...)`.
- **Token:** `GITHUB_TOKEN`, then `GH_TOKEN`, then `gh auth token`, all on the server's machine. Without one the public API is used (60 requests an hour) and the tab says "Set GITHUB_TOKEN or log in with gh…". Verified with the `gh` login only (no env token): Dependabot counts came back, so the keyring token carries that scope.
- **Changes from the fork:** the git status, ahead/behind and log helpers live in the service instead of upstream `git.ts`; `gh auth token` fallback; the location's directory (the session's worktree) instead of the project root; counts are `NonNegativeInt` (the fork's `Schema.Number` encoded as `number | "Infinity" | …`); https remotes with a user (`https://user@github.com/o/r`) are recognised. UI, per `DESIGN.md`: sentence-case headings over a hairline instead of uppercase labels, counts as one dotted line instead of bordered pills, SHAs, branches and issue numbers in monospace. Strings are the fork's, except the no-token note; the unused `view` string is dropped.
- **Kept from the fork, worth knowing:** when GitHub answers, "Recent commits" lists the GitHub default branch's commits, not the local branch's. Local commits show only without a GitHub remote or when the API fails.
- **Icon:** 2.x already ships `github` in `ui/src/icons/icon/additional-icons.ts`; nothing added.
- **Also:** listed in `gui-plugins/src/renderer.ts` and `main.ts`, and a "GitHub overview" line in the About Rig ledger.
- **Tests:** `schema/test/github-overview.test.ts` (3), `core/test/github-overview.test.ts` (4, real temp repos: local counts and commits, not a repo, remote parsing), `server/test/github.test.ts` (route end to end), `client/test/promise.test.ts` (new `github` key). gui-plugins suite passes.
- **Viewed:** a dev server (`bun run src/index.ts serve` in `packages/cli`) plus `packages/app` `bun dev`, on this repository: header, local work, commits, 10 checks, dependencies, issues, 2 PRs, in dark and light.
- **Merge risk:** one-line registrations in `core/src/instance.ts`, `schema/src/index.ts`, `protocol/src/api.ts` (3 lines), `protocol/src/client.ts`, `server/src/handlers.ts`, `client/script/generate.ts`, plus the generated client files.

## Feature: MCP tool inspector (built; tests, typecheck and the dev web app viewed; confirmed in the installed app)
"Inspect MCP tools" (command palette, and a link under "Manage MCP servers" in the session details flyout) opens a dialog: each MCP server with its status or tool count; a connected server expands to its tools. Each tool reads as its call signature, `name(query: string, limit?: number)`, optional parameters marked `?`, then its description (Markdown, first paragraph only) and, under "Show more", the full description and each parameter's description. A signature with more than four parameters shows only the required ones and `…` until expanded. Search matches server names, tool names and descriptions. Replaces the fork's expandable rows in the MCP dialog (`f8311699e2`, `fbeac135d3`).
- **Server route:** `GET /api/experimental/mcp/tool` (`experimental.mcp.tool.list`, so `client.experimental.mcp.tool.list(...)`) in the existing `server.mcp` group (`protocol/src/groups/mcp.ts`, `server/src/handlers/mcp.ts`), returning `Mcp.Service.tools()`. Schema `Mcp.Tool` (`schema/src/mcp.ts`): server, name, title, description, input schema; output schemas and annotations stay on the server. Experimental, like every new route. The codegen gives it the deprecated `client.mcp.tool.list` alias, as it does every experimental route.
- **Plugin:** `gui-plugins/src/mcp-tools` (`renderer.tsx`, lazy `dialog.tsx`, `parameters.ts` parses the input schema with Effect Schema: `type`, unions from `anyOf`/`oneOf`, `T[]`). Registered in `renderer.ts` and `main.ts`. The flyout link runs the command by id (`mcp-tools.open`) from `details/server-panel.tsx`, so no plugin imports another. A line in the About Rig ledger.
- **Changes from the fork:** no model needed (1.x listed tools through `tool.list` with a provider and model) and no name-prefix matching (2.x tags each tool with its server); a dialog of its own instead of rows in the upstream MCP dialog, which stays untouched; no "Required" pills (the `?` says it); Markdown rendered instead of raw `**`/`##`. The fork's palette commands from the same commits are not ported: provider health was dropped earlier (see the model selector), and 2.x has no follow-up mode setting to toggle.
- **Not covered:** the list refreshes when a server's status changes or the dialog reopens, not on `mcp.tools.changed` alone. Tools of client-attached MCP servers (never listed by `mcp.list`) are not shown.
- **Tests:** `server/test/mcp-tool.test.ts` (route end to end with a real stdio MCP server; checks that only the declared fields go over the wire), `gui-plugins/src/mcp-tools/parameters.test.ts` (3), `client/test/promise.test.ts` (new keys), protocol experimental-identifier test. `lint:changed` clean.
- **Viewed:** source server plus `packages/app` dev server against the real global config (gmail 23 tools, learn 3, littlebird "Sign in required", rea 229): palette and flyout entry points, expand, Show more/less, search with and without matches, a 20-parameter signature, dark and light, keyboard focus.
- **Merge risk:** a few lines each in `schema/src/mcp.ts`, `protocol/src/groups/mcp.ts`, `server/src/handlers/mcp.ts`, the generated client files, `details/server-panel.tsx` and `details/i18n/en.ts`, plus the one-line plugin registrations.

## Fix: updater downgrades (confirmed in the installed app's log)
`allowDowngrade` was on (inherited from upstream), so Rig 0.3.1 took the fork's latest release, 0.2.31 (1.x-based), as an update: every 10 minutes it downloaded about 150 MB and failed only because that build's bundle ID is `ai.opencode.desktop`. An older-versioned release with the Rig bundle ID would have installed on quit. `gui-plugins/src/updater/platform.ts` now sets it to false, as upstream's unmerged `electron-audit-11` branch does. It must stay after the `channel` assignment: electron-updater turns downgrades on when `channel` is set. A bad release is now replaced by a newer version, never rolled back. Verified in the launch log: "Update for version 0.3.1 is not available (latest version: 0.2.31, downgrade is disallowed)", then `up-to-date`.

## Fix: Rig app icon (confirmed in the installed app's Dock)
The installed Rig showed OpenCode's Dock icon. Only `icons/*/icon.png` had been ported; `icon.icns` and `dock.png` in all three channels were upstream's, and prod also bundled upstream's Icon Composer package (`icons/prod/icon.icon` → `Assets.car`), which macOS 26 draws the Dock icon from instead of the ICNS. The fork's `icon.icns` and `dock.png` (OpenCode's mark plus the cursor bar) are copied for prod, beta and dev, `icon.icon` is deleted and the prod `mac.icon`/`dmg.icon` override in `electron-builder.config.ts` is gone, so every channel uses the Rig ICNS, as 1.x did. `electron-builder.config.test.ts` checks the ICNS and that no channel ships an Icon Composer package. The built bundle has the Rig ICNS and no `Assets.car`.
- **Not done:** a Rig Icon Composer package (Liquid Glass styles on macOS 26). The ICNS is what 1.x shipped.

## Fix: Rig's own background server (done: released in v0.3.3; confirmed in the installed app)
Rig's bundled CLI reports channel `latest` so Zen sees the upstream version, and that same channel picked the shared registration (`~/.local/state/opencode/service.json`), port 49374 and `opencode.db`. Clients replace a server whose version differs from theirs, so on 2026-12-07 Homebrew `opencode` 2.4.5 replaced Rig's 2.2.5 server; Rig kept the URL, and the GitHub overview (a fork-only route) answered 404. Newer upstream servers had also migrated the shared database past 2.2.5's schema (2026-11-29 and 2026-12-06).
- **CLI:** a second build constant, `OPENCODE_SERVICE_CHANNEL` (`cli/src/version.ts`, defaults to `OPENCODE_CHANNEL`), drives only the service registration, config file, port (`service-config.ts`) and database (`database-path.ts`). `cli/script/build.ts` sets it to `rig`: `service-rig.json`, port 29971, `opencode-rig.db`, own password in `~/.config/opencode/service-rig.json`. The user agent still says `latest`. A rig build never adopts the shared `service.json` registration.
- **Desktop:** `registrationFile()` in `desktop/src/main/service/sidecar-probe.ts`, used by the probe and `background-service.ts`, points packaged builds at `service-rig.json`; `OPENCODE_DESKTOP_SERVER_CHANNEL=local` still means `service-local.json`.
- **History:** `opencode.db` was copied once with `VACUUM INTO 'opencode-rig.db'` (374 sessions, integrity ok); the two now diverge. Logins and config stay shared.
- **Checked:** `cli/test/service.test.ts` (file name and port), cli and desktop service suites, typecheck. The installed app runs `service-rig.json` on 29971 with `opencode-rig.db` beside Homebrew's 2.4.5 on 49374; `GET /api/github/overview` answers 200 and the user saw the tab load.
- **Terminal:** `opencode service …` from Homebrew manages the official server only; Rig's is managed with its staged `opencode-cli`.
- **Released:** run 48201914143 published v0.3.3 as Latest on 2026-12-08 with all four files (DMG, zip, blockmap, `latest-mac.yml`), and the live `latest-mac.yml` reads 0.3.3. The run warned that some actions it uses still target Node 20, which GitHub is retiring; nothing failed.

## Fix: terminal image paste (confirmed by the user in the installed 0.3.4 app)
Pasting into the terminal pane only handled text. A clipboard image carries no `text/plain`, so the paste handler in `gui-plugins/src/terminal/terminal.tsx` returned without doing anything, and image-aware prompts (Codex, Claude Code) never saw it. Text paste worked; image paste silently failed every time. (The report of "sending a message interrupted Codex's stream" was Codex's own TUI behavior: Rig forwards keys verbatim, and Rig's composer never interrupts an admitted send.)
- **Why not `getPathForFile`:** Electron's `webUtils.getPathForFile` returns `""` for in-memory clipboard images; it only resolves files that already exist on disk. The composer handles that by sending inline bytes.
- **Fix:** `desktop/src/main/files/index.ts` gained `clipboardImagePath`, which writes the clipboard image to a temp PNG (`fs.makeTempFile`) and returns its path; the clipboard-reading code is now one shared helper used by `readClipboardImage` too. It is exposed as `ctx.desktop.clipboardImagePath()` (`plugin/src/gui/host-apis.ts`, wired in `app/src/runtime/plugin/host-apis.tsx` and `desktop/src/renderer/platform/files.ts`). When a paste has no text, the terminal handler pastes that path, which the TUI attaches as an image.
- **Checked:** terminal unit tests, the new `pasting into the terminal sends the clipboard to the shell` e2e test (`app/e2e/regression/terminal.spec.ts`; the Oct 30 persistent-PTY rewrite had deleted its predecessor), typecheck and lint across desktop, app, gui-plugins and plugin, and the user confirmed image paste in the installed app.

## Issues to resolve: not yet checked in the installed app
Free models are rate limited, so anything that can only be seen with one has to wait. If a feature cannot be checked with a paid model either, it stays on this list until someone has seen it work.
- **Provider health pill:** shows only when a provider fails, and has not been seen on screen. Needs a failing provider (a free model out of quota, or a paid model with a bad key). Tests and typecheck pass.
- **Upstream watcher, GitHub side:** the issue and comment steps (`publish()`) have not run; they need `migrate-v2` on the default branch, then a manual run from the Actions tab. The canary's "refused" outcome has never been seen: on 2026-11-02 this machine was over the free limit, so both 1.19.5 and 2.2.5 got HTTP 429 `FreeUsageLimitError`.

## Test notes
- **The packaged build cannot run beside the real one.** `OPENCODE_DESKTOP_TEST_ROOT` separates its profile, but its server still wants the managed port, and `OPENCODE_DESKTOP_ISOLATED_SERVER` only works unpackaged. To see desktop-only UI without quitting Rig, use the web dev app with a temporary local patch.
- **e2e without Playwright's browser:** a throwaway config that sets `channel: "chrome"` on the projects runs the suite on the installed Chrome. Set `PLAYWRIGHT_PORT=4444`: the default 3000 belongs to the Eidos Dashboard.
- **Server changes need the whole install flow.** `packages/desktop` `bun run build` does not compile the server: it copies `packages/cli/dist`, which goes stale. After any change under core, protocol or server, run `bun run build --single` in `packages/cli` first (needs bun 1.4.4; the repo checks the version), then the desktop `build` and `pack`.
- **Same-version staging hides a new server.** Rig stages its bundled CLI to `~/Library/Application Support/ai.opencode.desktop.rig/cli/<version>-<arch>/` and reuses it whenever that folder exists, and the version stays 2.2.5. Move that `cli` folder aside (it is only a copy) before launching a rebuilt Rig.
- **Rig runs its own background server** (`service-rig.json`, port 29971, `opencode-rig.db`; see "Rig's own background server"). A Rig server of the same version is adopted; to test a rebuilt server, stop Rig's (SIGTERM the pid in `service-rig.json`) as well as moving the staged `cli` folder aside.
- **A running window caches failed requests.** After the server changes, reload (View → Reload) or relaunch Rig; otherwise a result cached from the old server stays on screen.
- Run app tests with `bun run test:unit` (a bare `bun test` skips the solid conditions and fails to load). `bootstrap.test.ts` "recovers project metadata after the connection to the server is dropped" fails on the untouched baseline too.

## Open questions
- Which of the 152 `gone-in-v2` files are fork features vs. upstream code the fork merely touched?
## Findings so far
- `packages/opencode` no longer exists in 2.2.5; its code moved into `packages/core` / `packages/cli`. Its 25 fork-touched files (e.g. `session/llm/request.ts`, which held `ZEN_USER_AGENT`) must be re-found in the new layout.
- 2.x builds the Zen request headers in `packages/core/src/session/model-request.ts` (`x-opencode-client`) and `packages/core/src/plugin/provider/opencode.ts` (User-Agent).
- 63 of the `gone-in-v2` files are in `packages/app/src`, so the app UI was reorganized; check which are fork features.

## Counts
| Category | Files | Action |
|---|---|---|
| clean | 166 | Port as-is |
| added-by-fork/path-free | 68 | Copy over |
| added-by-fork/path-taken | 1 | Merge by hand |
| conflict | 75 | Re-apply by hand |
| gone-in-v2 | 152 | Find the 2.x equivalent |
| deleted-by-fork | 40 | Decide |

## clean (166)
Fork changed it; upstream did not touch it 1.19.5→2.2.5. `git apply` the fork diff.

- [x] `packages/console/app/src/asset/logo-ornate-dark.svg`
- [x] `packages/console/app/src/asset/logo-ornate-light.svg`
- [x] `packages/desktop/.gitignore`
- [x] `packages/desktop/icons/beta/128x128.png`
- [x] `packages/desktop/icons/beta/128x128@2x.png`
- [x] `packages/desktop/icons/beta/32x32.png`
- [x] `packages/desktop/icons/beta/64x64.png`
- [x] `packages/desktop/icons/beta/Square107x107Logo.png`
- [x] `packages/desktop/icons/beta/Square142x142Logo.png`
- [x] `packages/desktop/icons/beta/Square150x150Logo.png`
- [x] `packages/desktop/icons/beta/Square284x284Logo.png`
- [x] `packages/desktop/icons/beta/Square30x30Logo.png`
- [x] `packages/desktop/icons/beta/Square310x310Logo.png`
- [x] `packages/desktop/icons/beta/Square44x44Logo.png`
- [x] `packages/desktop/icons/beta/Square71x71Logo.png`
- [x] `packages/desktop/icons/beta/Square89x89Logo.png`
- [x] `packages/desktop/icons/beta/StoreLogo.png`
- [x] `packages/desktop/icons/beta/android/mipmap-hdpi/ic_launcher.png`
- [x] `packages/desktop/icons/beta/android/mipmap-hdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/beta/android/mipmap-hdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/beta/android/mipmap-mdpi/ic_launcher.png`
- [x] `packages/desktop/icons/beta/android/mipmap-mdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/beta/android/mipmap-mdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/beta/android/mipmap-xxxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/beta/icon.ico`
- [x] `packages/desktop/icons/beta/icon.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-20x20@1x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-20x20@2x-1.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-20x20@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-20x20@3x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-29x29@1x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-29x29@2x-1.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-29x29@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-29x29@3x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-40x40@1x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-40x40@2x-1.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-40x40@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-40x40@3x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-512@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-60x60@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-60x60@3x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-76x76@1x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-76x76@2x.png`
- [x] `packages/desktop/icons/beta/ios/AppIcon-83.5x83.5@2x.png`
- [x] `packages/desktop/icons/dev/128x128.png`
- [x] `packages/desktop/icons/dev/128x128@2x.png`
- [x] `packages/desktop/icons/dev/32x32.png`
- [x] `packages/desktop/icons/dev/64x64.png`
- [x] `packages/desktop/icons/dev/Square107x107Logo.png`
- [x] `packages/desktop/icons/dev/Square142x142Logo.png`
- [x] `packages/desktop/icons/dev/Square150x150Logo.png`
- [x] `packages/desktop/icons/dev/Square284x284Logo.png`
- [x] `packages/desktop/icons/dev/Square30x30Logo.png`
- [x] `packages/desktop/icons/dev/Square310x310Logo.png`
- [x] `packages/desktop/icons/dev/Square44x44Logo.png`
- [x] `packages/desktop/icons/dev/Square71x71Logo.png`
- [x] `packages/desktop/icons/dev/Square89x89Logo.png`
- [x] `packages/desktop/icons/dev/StoreLogo.png`
- [x] `packages/desktop/icons/dev/android/mipmap-hdpi/ic_launcher.png`
- [x] `packages/desktop/icons/dev/android/mipmap-hdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/dev/android/mipmap-hdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/dev/android/mipmap-mdpi/ic_launcher.png`
- [x] `packages/desktop/icons/dev/android/mipmap-mdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/dev/android/mipmap-mdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/dev/android/mipmap-xxxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/dev/icon.ico`
- [x] `packages/desktop/icons/dev/icon.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-20x20@1x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-20x20@2x-1.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-20x20@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-20x20@3x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-29x29@1x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-29x29@2x-1.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-29x29@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-29x29@3x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-40x40@1x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-40x40@2x-1.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-40x40@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-40x40@3x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-512@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-60x60@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-60x60@3x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-76x76@1x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-76x76@2x.png`
- [x] `packages/desktop/icons/dev/ios/AppIcon-83.5x83.5@2x.png`
- [x] `packages/desktop/icons/prod/128x128.png`
- [x] `packages/desktop/icons/prod/128x128@2x.png`
- [x] `packages/desktop/icons/prod/32x32.png`
- [x] `packages/desktop/icons/prod/64x64.png`
- [x] `packages/desktop/icons/prod/Square107x107Logo.png`
- [x] `packages/desktop/icons/prod/Square142x142Logo.png`
- [x] `packages/desktop/icons/prod/Square150x150Logo.png`
- [x] `packages/desktop/icons/prod/Square284x284Logo.png`
- [x] `packages/desktop/icons/prod/Square30x30Logo.png`
- [x] `packages/desktop/icons/prod/Square310x310Logo.png`
- [x] `packages/desktop/icons/prod/Square44x44Logo.png`
- [x] `packages/desktop/icons/prod/Square71x71Logo.png`
- [x] `packages/desktop/icons/prod/Square89x89Logo.png`
- [x] `packages/desktop/icons/prod/StoreLogo.png`
- [x] `packages/desktop/icons/prod/android/mipmap-hdpi/ic_launcher.png`
- [x] `packages/desktop/icons/prod/android/mipmap-hdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/prod/android/mipmap-hdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/prod/android/mipmap-mdpi/ic_launcher.png`
- [x] `packages/desktop/icons/prod/android/mipmap-mdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/prod/android/mipmap-mdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxxhdpi/ic_launcher.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxxhdpi/ic_launcher_foreground.png`
- [x] `packages/desktop/icons/prod/android/mipmap-xxxhdpi/ic_launcher_round.png`
- [x] `packages/desktop/icons/prod/icon.ico`
- [x] `packages/desktop/icons/prod/icon.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-20x20@1x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-20x20@2x-1.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-20x20@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-20x20@3x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-29x29@1x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-29x29@2x-1.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-29x29@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-29x29@3x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-40x40@1x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-40x40@2x-1.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-40x40@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-40x40@3x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-512@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-60x60@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-60x60@3x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-76x76@1x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-76x76@2x.png`
- [x] `packages/desktop/icons/prod/ios/AppIcon-83.5x83.5@2x.png`
- [x] `packages/stats/app/src/asset/logo-ornate-dark.svg`
- [x] `packages/stats/app/src/asset/logo-ornate-light.svg`
- [x] `packages/stats/core/src/domain/home.ts`
- [x] `packages/ui/src/assets/favicon/apple-touch-icon-v3.png`
- [x] `packages/ui/src/assets/favicon/apple-touch-icon.png`
- [x] `packages/ui/src/assets/favicon/favicon-96x96-v3.png`
- [x] `packages/ui/src/assets/favicon/favicon-96x96.png`
- [x] `packages/ui/src/assets/favicon/favicon-v3.ico`
- [x] `packages/ui/src/assets/favicon/favicon-v3.svg`
- [x] `packages/ui/src/assets/favicon/favicon.ico`
- [x] `packages/ui/src/assets/favicon/favicon.svg`
- [x] `packages/ui/src/assets/favicon/site.webmanifest`
- [x] `packages/ui/src/assets/favicon/web-app-manifest-192x192.png`
- [x] `packages/ui/src/assets/favicon/web-app-manifest-512x512.png`
- [x] `packages/ui/src/components/favicon.tsx`
- [x] `packages/ui/src/components/logo.tsx`

## added-by-fork/path-free (68)
New fork file; path is free in v2.2.5. Copy, then fix imports against 2.x.

- [ ] `.claude/launch.json`
- [x] `.github/workflows/upstream-scan.yml` — rewritten, see "upstream watcher"
- [ ] `assets/logo-rig-dark.svg`
- [ ] `assets/logo-rig-light.svg`
- [ ] `assets/og-image.html`
- [ ] `assets/og-image.png`
- [ ] `docs/claude-cli-conversation-check.json`
- [ ] `docs/review-v2-hunk-staging.md`
- [x] `packages/app/src/components/dialog-select-mcp-helpers.test.ts` — now `gui-plugins/src/mcp-tools/parameters.ts`, see "MCP tool inspector"
- [x] `packages/app/src/components/dialog-select-mcp-helpers.ts` — now `gui-plugins/src/mcp-tools/parameters.ts`, see "MCP tool inspector"
- [x] `packages/app/src/components/dialog-select-mcp.stories.tsx` — not ported; the inspector is a plugin dialog
- [ ] `packages/app/src/components/model-capability-chips.stories.tsx`
- [ ] `packages/app/src/components/model-capability-tags.test.ts`
- [x] `packages/app/src/components/model-capability-tags.ts` — ported as `providers/models/capabilities.ts`
- [ ] `packages/app/src/components/prompt-input/context-items.stories.tsx`
- [ ] `packages/app/src/components/settings-v2/parts/models-group-trigger.stories.tsx`
- [ ] `packages/app/src/components/settings-v2/parts/models-group-trigger.tsx`
- [ ] `packages/app/src/context/provider-health-sync.ts`
- [ ] `packages/app/src/context/provider-health.test.ts`
- [ ] `packages/app/src/context/provider-health.ts`
- [x] `packages/app/src/pages/session/github-overview-tab.tsx` — now the built-in plugin `gui-plugins/src/github`, see "GitHub overview"
- [ ] `packages/app/src/pages/session/terminal-mount.ts`
- [ ] `packages/app/src/pages/session/timeline/steer-chip.stories.tsx`
- [ ] `packages/app/src/pages/session/timeline/steer-chip.tsx`
- [x] `packages/app/src/pages/session/usage-panel.tsx` — ported as `packages/gui-plugins/src/usage/panel.tsx`
- [x] `packages/app/src/utils/scratch-project.ts` (superseded: see "projectless sessions")
- [ ] `packages/app/src/utils/terminal-modes.test.ts`
- [ ] `packages/app/src/utils/terminal-modes.ts`
- [ ] `packages/app/test-browser/terminal-mode-restore.test.ts`
- [ ] `packages/app/test-browser/terminal-mount.test.ts`
- [ ] `packages/core/script/verify-claude-conversation.ts`
- [ ] `packages/core/src/cli-agent-language-model.ts`
- [ ] `packages/core/src/cli-auth.ts`
- [x] `packages/core/src/github-overview.ts` — ported, with its own git helpers, see "GitHub overview"
- [ ] `packages/core/src/model-default.ts`
- [ ] `packages/core/src/plugin/provider/cli-agents.ts`
- [ ] `packages/core/src/plugin/provider/command-code.ts`
- [ ] `packages/core/src/review.ts`
- [ ] `packages/core/test/cli-agent-language-model.test.ts`
- [ ] `packages/core/test/cli-node-runtime.test.ts`
- [ ] `packages/core/test/model-default.test.ts`
- [ ] `packages/core/test/review.test.ts`
- [ ] `packages/desktop/build/DMG-ARTWORK-BRIEF.md`
- [ ] `packages/desktop/build/background.png`
- [ ] `packages/desktop/build/background.svg`
- [ ] `packages/desktop/build/fix-dmg-background.sh`
- [ ] `packages/desktop/build/make-background.py`
- [x] `packages/desktop/build/refresh-update-feed.py` — ported, see "release workflow"
- [ ] `packages/desktop/fork.ts`
- [x] `packages/desktop/resources/opencode-usage` — superseded: the query lives in `gui-plugins/src/usage/query.ts`
- [ ] `packages/llm/test/protocols/shared.test.ts`
- [ ] `packages/opencode/src/plugin/cli-providers.ts`
- [ ] `packages/opencode/src/plugin/deepinfra.ts`
- [ ] `packages/opencode/src/util/random.ts`
- [ ] `packages/opencode/test/util/random.test.ts`
- [x] `packages/protocol/src/groups/github-overview.ts` — now `groups/github.ts`, see "GitHub overview"
- [ ] `packages/protocol/src/groups/review.ts`
- [x] `packages/schema/src/github-overview.ts` — ported, see "GitHub overview"
- [ ] `packages/schema/src/review.ts`
- [x] `packages/schema/test/github-overview.test.ts` — ported
- [ ] `packages/sdk/js/test/params-security.test.ts`
- [ ] `packages/sdk/js/test/review-client.test.ts`
- [x] `packages/server/src/handlers/github-overview.ts` — now `handlers/github.ts`, see "GitHub overview"
- [ ] `packages/server/src/handlers/review.ts`
- [ ] `packages/ui/src/components/resize-handle.test.ts`
- [ ] `packages/ui/src/v2/components/tooltip-v2.test.ts`
- [x] `script/upstream-scan.ts` — rewritten, see "upstream watcher"
- [ ] `specs/fix-non-git-project-picker.md`

## added-by-fork/path-taken (1)
New fork file, but upstream now has a file at that path.

- [x] `.github/workflows/release.yml` — now `rig-release.yml`, see "release workflow"

## conflict (75)
Both sides changed it. Many are only version bumps in package.json (trivial); the rest need real merging.

- [ ] `.gitignore`
- [ ] `.opencode/tool/github-pr-search.ts`
- [x] `README.md`
- [ ] `package.json`
- [ ] `packages/app/e2e/user-story/model-selection-flow.spec.ts`
- [ ] `packages/app/index.html`
- [ ] `packages/app/package.json`
- [ ] `packages/app/src/app.tsx`
- [ ] `packages/app/src/entry.tsx`
- [ ] `packages/cli/package.json`
- [ ] `packages/cli/script/build.ts`
- [ ] `packages/codemode/package.json`
- [ ] `packages/console/app/package.json`
- [ ] `packages/core/package.json`
- [ ] `packages/core/src/filesystem/search.ts`
- [ ] `packages/core/src/git.ts`
- [ ] `packages/core/src/integration.ts`
- [ ] `packages/core/src/integration/connection.ts`
- [ ] `packages/core/src/location-services.ts`
- [ ] `packages/core/src/plugin/host.ts`
- [ ] `packages/core/src/plugin/provider.ts`
- [ ] `packages/core/src/plugin/provider/github-copilot.ts`
- [ ] `packages/core/src/project.ts`
- [ ] `packages/core/test/catalog.test.ts`
- [ ] `packages/core/test/filesystem/search.test.ts`
- [ ] `packages/core/test/integration.test.ts`
- [ ] `packages/core/test/plugin/host.ts`
- [ ] `packages/core/test/project.test.ts`
- [ ] `packages/desktop/electron-builder.config.test.ts`
- [ ] `packages/desktop/electron-builder.config.ts`
- [ ] `packages/desktop/icons/beta/dock.png`
- [ ] `packages/desktop/icons/beta/icon.icns`
- [ ] `packages/desktop/icons/dev/dock.png`
- [ ] `packages/desktop/icons/dev/icon.icns`
- [ ] `packages/desktop/icons/prod/dock.png`
- [ ] `packages/desktop/icons/prod/icon.icns`
- [ ] `packages/desktop/package.json`
- [ ] `packages/desktop/src/main/constants.ts`
- [ ] `packages/desktop/src/main/env.d.ts`
- [ ] `packages/desktop/src/main/index.ts`
- [x] `packages/desktop/src/main/ipc.ts` — usage-only change, superseded by the `usage` plugin contract
- [x] `packages/desktop/src/preload/index.ts` — usage-only change, superseded
- [x] `packages/desktop/src/preload/types.ts` — usage-only change, superseded
- [ ] `packages/desktop/src/renderer/index.html`
- [ ] `packages/desktop/src/renderer/index.tsx`
- [ ] `packages/function/package.json`
- [ ] `packages/http-recorder/package.json`
- [ ] `packages/plugin/package.json`
- [ ] `packages/protocol/src/api.ts`
- [ ] `packages/schema/src/connection.ts`
- [ ] `packages/schema/src/index.ts`
- [ ] `packages/schema/src/integration.ts`
- [ ] `packages/script/src/index.ts`
- [ ] `packages/server/package.json`
- [ ] `packages/server/src/handlers.ts`
- [ ] `packages/session-ui/package.json`
- [ ] `packages/session-ui/src/components/line-comment-annotations.tsx`
- [ ] `packages/session-ui/src/components/line-comment.tsx`
- [ ] `packages/session-ui/src/v2/components/line-comment-annotations-v2.tsx`
- [ ] `packages/session-ui/src/v2/components/session-review-file-preview-v2.tsx`
- [ ] `packages/session-ui/src/v2/components/session-review-v2.css`
- [ ] `packages/session-ui/src/v2/components/session-review-v2.tsx`
- [ ] `packages/stats/app/package.json`
- [ ] `packages/stats/app/src/routes/index.tsx`
- [ ] `packages/stats/core/package.json`
- [ ] `packages/stats/server/package.json`
- [ ] `packages/tui/package.json`
- [ ] `packages/tui/src/component/error-component.tsx`
- [ ] `packages/tui/src/context/local.tsx`
- [ ] `packages/ui/package.json`
- [ ] `packages/ui/src/components/resize-handle.css`
- [ ] `packages/web/package.json`
- [ ] `packages/web/src/components/Hero.astro`
- [ ] `packages/web/src/content/docs/providers.mdx`
- [ ] `sdks/vscode/package.json`

## gone-in-v2 (152)
File no longer exists in 2.2.5 (moved/rewritten). Decide per file: re-implement, already provided by 2.x, or drop.

- [ ] `.github/workflows/storybook.yml`
- [ ] `.github/workflows/test.yml`
- [ ] `.github/workflows/typecheck.yml`
- [ ] `.opencode/tool/github-triage.ts`
- [ ] `github/index.ts`
- [ ] `packages/app/src/components/dialog-connect-provider.tsx`
- [ ] `packages/app/src/components/dialog-manage-models.tsx`
- [x] `packages/app/src/components/dialog-select-mcp.tsx` — the inspector is now the built-in plugin `gui-plugins/src/mcp-tools`
- [ ] `packages/app/src/components/dialog-select-model.tsx`
- [ ] `packages/app/src/components/model-tooltip.tsx`
- [ ] `packages/app/src/components/prompt-input-v2.tsx`
- [ ] `packages/app/src/components/prompt-input.tsx`
- [ ] `packages/app/src/components/prompt-input/context-items.tsx`
- [ ] `packages/app/src/components/prompt-input/submit.test.ts`
- [ ] `packages/app/src/components/prompt-input/submit.ts`
- [ ] `packages/app/src/components/session/session-context-breakdown.ts`
- [ ] `packages/app/src/components/settings-providers.tsx`
- [ ] `packages/app/src/components/settings-v2/models.tsx`
- [ ] `packages/app/src/components/settings-v2/providers.tsx`
- [ ] `packages/app/src/components/settings-v2/settings-v2.css`
- [ ] `packages/app/src/components/status-popover-body.tsx`
- [ ] `packages/app/src/components/status-popover-indicator.test.ts`
- [ ] `packages/app/src/components/status-popover-indicator.ts`
- [ ] `packages/app/src/components/status-popover.tsx`
- [ ] `packages/app/src/components/terminal.tsx`
- [ ] `packages/app/src/components/titlebar-tab-nav.tsx`
- [ ] `packages/app/src/components/titlebar-tab-strip.tsx`
- [ ] `packages/app/src/context/global-sync/bootstrap.test.ts`
- [ ] `packages/app/src/context/global-sync/bootstrap.ts`
- [ ] `packages/app/src/context/global-sync/child-store.ts`
- [ ] `packages/app/src/context/global.tsx`
- [ ] `packages/app/src/context/language.tsx`
- [ ] `packages/app/src/context/layout-tabs.ts`
- [ ] `packages/app/src/context/layout.tsx`
- [ ] `packages/app/src/context/models.tsx`
- [x] `packages/app/src/context/platform.tsx` — usage-only change, superseded
- [ ] `packages/app/src/context/prompt-state.test.ts`
- [ ] `packages/app/src/context/prompt-state.ts`
- [ ] `packages/app/src/context/prompt.tsx`
- [ ] `packages/app/src/context/server-session.ts`
- [ ] `packages/app/src/context/server-sync.tsx`
- [ ] `packages/app/src/context/settings.tsx`
- [ ] `packages/app/src/context/tabs.tsx`
- [ ] `packages/app/src/context/terminal.test.ts`
- [ ] `packages/app/src/context/terminal.tsx`
- [ ] `packages/app/src/desktop-menu.ts`
- [ ] `packages/app/src/pages/home/home-controller.ts`
- [ ] `packages/app/src/pages/home/home-projects-controller.tsx`
- [ ] `packages/app/src/pages/home/home-projects-view.tsx`
- [ ] `packages/app/src/pages/home/home-projects.tsx`
- [ ] `packages/app/src/pages/home/home-sessions-controller.tsx`
- [ ] `packages/app/src/pages/layout.tsx`
- [ ] `packages/app/src/pages/layout/helpers.test.ts`
- [ ] `packages/app/src/pages/layout/helpers.ts`
- [ ] `packages/app/src/pages/session.tsx`
- [ ] `packages/app/src/pages/session/composer/prompt-model-selection.ts`
- [ ] `packages/app/src/pages/session/helpers.test.ts`
- [ ] `packages/app/src/pages/session/helpers.ts`
- [ ] `packages/app/src/pages/session/session-side-panel.tsx`
- [ ] `packages/app/src/pages/session/terminal-panel-v2.tsx`
- [ ] `packages/app/src/pages/session/terminal-panel.tsx`
- [ ] `packages/app/src/pages/session/timeline/message-timeline.tsx`
- [ ] `packages/app/src/pages/session/v2/review-diff-kinds.test.ts`
- [ ] `packages/app/src/pages/session/v2/review-diff-kinds.ts`
- [ ] `packages/app/src/pages/session/v2/review-panel-v2-state.ts`
- [ ] `packages/app/src/pages/session/v2/review-panel-v2.tsx`
- [ ] `packages/app/src/utils/runtime-adapters.ts`
- [ ] `packages/app/src/utils/server-compat.ts`
- [ ] `packages/client/src/generated-effect/client.ts`
- [ ] `packages/client/src/generated/client.ts`
- [ ] `packages/client/src/generated/types.ts`
- [ ] `packages/console/app/src/routes/workspace/common.tsx`
- [ ] `packages/console/core/package.json`
- [ ] `packages/console/core/script/promote-models.ts`
- [ ] `packages/console/core/script/pull-models.ts`
- [ ] `packages/console/core/script/update-models.ts`
- [ ] `packages/console/function/package.json`
- [ ] `packages/console/mail/package.json`
- [ ] `packages/console/support/package.json`
- [ ] `packages/core/src/catalog.ts`
- [ ] `packages/core/src/global.ts`
- [ ] `packages/core/src/installation/version.ts`
- [ ] `packages/core/src/plugin/provider/deepinfra.ts`
- [ ] `packages/core/test/plugin/provider-deepinfra.test.ts`
- [ ] `packages/desktop/scripts/copy-metainfo.ts`
- [ ] `packages/desktop/src/main/background-cli.ts`
- [ ] `packages/desktop/src/main/server.ts`
- [ ] `packages/desktop/src/main/sidecar.ts`
- [ ] `packages/desktop/src/main/updater-controller.ts`
- [ ] `packages/desktop/src/main/updater.ts`
- [ ] `packages/desktop/src/main/windows.ts`
- [ ] `packages/effect-drizzle-sqlite/package.json`
- [ ] `packages/effect-sqlite-node/package.json`
- [ ] `packages/enterprise/package.json`
- [ ] `packages/enterprise/vite.config.ts`
- [ ] `packages/llm/package.json`
- [ ] `packages/llm/script/recording-cost-report.ts`
- [ ] `packages/llm/src/protocols/shared.ts`
- [ ] `packages/llm/src/provider-error.ts`
- [ ] `packages/llm/test/provider-error.test.ts`
- [ ] `packages/opencode/package.json`
- [ ] `packages/opencode/script/build-node.ts`
- [ ] `packages/opencode/script/build.ts`
- [ ] `packages/opencode/script/publish.ts`
- [ ] `packages/opencode/src/acp/tool.ts`
- [ ] `packages/opencode/src/cli/cmd/github.handler.ts`
- [ ] `packages/opencode/src/cli/cmd/run.ts`
- [ ] `packages/opencode/src/id/id.ts`
- [ ] `packages/opencode/src/lsp/server.ts`
- [ ] `packages/opencode/src/plugin/github-copilot/copilot.ts`
- [ ] `packages/opencode/src/plugin/index.ts`
- [ ] `packages/opencode/src/plugin/openai/codex.ts`
- [ ] `packages/opencode/src/plugin/snowflake-cortex.ts`
- [ ] `packages/opencode/src/provider/provider.ts`
- [ ] `packages/opencode/src/server/routes/instance/httpapi/groups/instance.ts`
- [ ] `packages/opencode/src/server/routes/instance/httpapi/handlers/instance.ts`
- [x] `packages/opencode/src/server/routes/instance/httpapi/server.ts` — usage-only change (`/usage` route), superseded
- [ ] `packages/opencode/src/session/llm/request.ts`
- [ ] `packages/opencode/src/util/archive.ts`
- [ ] `packages/opencode/test/acp/tool.test.ts`
- [ ] `packages/opencode/test/auth/auth.test.ts`
- [ ] `packages/opencode/test/config/config.test.ts`
- [ ] `packages/opencode/test/lsp/jdtls-root.test.ts`
- [ ] `packages/opencode/test/provider/provider.test.ts`
- [ ] `packages/opencode/test/server/httpapi-sdk.test.ts`
- [ ] `packages/plugin/src/index.ts`
- [ ] `packages/plugin/src/v2/effect/integration.ts`
- [ ] `packages/sdk/js/package.json`
- [ ] `packages/sdk/js/script/build.ts`
- [ ] `packages/sdk/js/src/v2/client.ts`
- [ ] `packages/sdk/js/src/v2/gen/client/client.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/client/types.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/client/utils.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/core/bodySerializer.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/core/params.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/core/serverSentEvents.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/core/types.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/core/utils.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/sdk.gen.ts`
- [ ] `packages/sdk/js/src/v2/gen/types.gen.ts`
- [ ] `packages/sdk/openapi.json`
- [ ] `packages/session-ui/src/v2/components/prompt-input/index.tsx`
- [ ] `packages/session-ui/src/v2/components/prompt-input/types.ts`
- [ ] `packages/slack/package.json`
- [ ] `packages/tui/src/context/project.tsx`
- [ ] `packages/ui/src/components/icon.tsx`
- [ ] `packages/ui/src/v2/components/icon.tsx`
- [ ] `packages/ui/src/v2/components/line-comment-v2.tsx`
- [ ] `packages/ui/src/v2/components/tooltip-v2.css`
- [ ] `packages/ui/src/v2/components/wordmark-v2.tsx`
- [ ] `packages/web/src/assets/logo-ornate-dark.svg`
- [ ] `packages/web/src/assets/logo-ornate-light.svg`

## deleted-by-fork (40)
Fork deleted it (CI workflows, translated READMEs). Repeat the deletion only if still wanted.

- [ ] `.github/workflows/close-issues.yml`
- [ ] `.github/workflows/close-prs.yml`
- [ ] `.github/workflows/compliance-close.yml`
- [ ] `.github/workflows/containers.yml`
- [ ] `.github/workflows/deploy.yml`
- [ ] `.github/workflows/docs-update.yml`
- [ ] `.github/workflows/duplicate-issues.yml`
- [ ] `.github/workflows/nix-eval.yml`
- [ ] `.github/workflows/notify-discord.yml`
- [ ] `.github/workflows/opencode.yml`
- [ ] `.github/workflows/pr-management.yml`
- [ ] `.github/workflows/pr-standards.yml`
- [ ] `.github/workflows/publish-github-action.yml`
- [ ] `.github/workflows/publish-vscode.yml`
- [ ] `.github/workflows/publish.yml`
- [ ] `.github/workflows/release-github-action.yml`
- [ ] `.github/workflows/review.yml`
- [ ] `.github/workflows/stats.yml`
- [ ] `.github/workflows/triage.yml`
- [x] `README.ar.md`
- [x] `README.bn.md`
- [x] `README.br.md`
- [x] `README.bs.md`
- [x] `README.da.md`
- [x] `README.de.md`
- [x] `README.es.md`
- [x] `README.fr.md`
- [x] `README.gr.md`
- [x] `README.it.md`
- [x] `README.ja.md`
- [x] `README.ko.md`
- [x] `README.no.md`
- [x] `README.pl.md`
- [x] `README.ru.md`
- [x] `README.th.md`
- [x] `README.tr.md`
- [x] `README.uk.md`
- [x] `README.vi.md`
- [x] `README.zh.md`
- [x] `README.zht.md`
