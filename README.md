<p align="center">
  <a href="https://github.com/toshon-jennings/opencode-rig">
    <picture>
      <source srcset="assets/logo-rig-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset="assets/logo-rig-light.svg" media="(prefers-color-scheme: light)">
      <img src="assets/logo-rig-light.svg" alt="OpenCode Rig logo">
    </picture>
  </a>
</p>
<p align="center">OpenCode Rig: an unofficial desktop fork of the open source AI coding agent.</p>

> [!IMPORTANT]
> **This is an unofficial community fork.** It is not built, maintained, endorsed or supported by the OpenCode team, and it is not affiliated with them in any way.
>
> Please do not file issues about this fork on the upstream tracker or ask the OpenCode maintainers for help with it. Report problems at [toshon-jennings/opencode-rig/issues](https://github.com/toshon-jennings/opencode-rig/issues).
>
> For the official project, see [opencode.ai](https://opencode.ai) and [anomalyco/opencode](https://github.com/anomalyco/opencode). "OpenCode" and the OpenCode logo belong to their owners; the mark above is a modified version used only to tell this fork apart.

Rig is the OpenCode desktop app with a few additions. Almost everything in it is upstream OpenCode 2.x; the list below is what differs.

### What Rig adds

- **Usage report.** Token and cost totals for every model (messages, input, output, reasoning, cache reads and writes, cost, and a total row), always on across the bottom of the window. Drag its top edge to resize it, or collapse it to a one-line bar of total input, output and cost. It refreshes every 30 seconds and sums every `opencode*.db` in `~/.local/share/opencode`. Needs the `sqlite3` binary, which macOS ships.
- **GitHub overview.** A GitHub tab in the session side panel for Git projects: the repository's stars, forks and language; your local branch, staged, unstaged and untracked files, and how far you are ahead of or behind the remote; recent commits, workflow runs, Dependabot alerts, open issues and pull requests. Each row opens on GitHub. It uses `GITHUB_TOKEN`, then `GH_TOKEN`, then your `gh` login; without any of them it falls back to GitHub's public limit of 60 requests an hour, and private data is missing.
- **MCP tool inspector.** "Inspect MCP tools" in the command palette lists each MCP server's tools as call signatures, such as `search(query: string, limit?: number)`, with their descriptions and a search box.
- **Review hunk staging.** In the Review panel's working-tree view, pick changes by line, then keep only those or undo them. Both rewrite the file and ask first; neither touches the git index.
- **Pinned context files.** Pin a file chip in the composer and it goes with every later prompt instead of being cleared after a send.
- **Provider health.** A pill in the composer when the provider answering the session starts failing or slowing down. Nothing is shown while it is healthy.
- **Sessions without a project.** Choose "No project" in the new-session location menu to chat in `~/no-project-chats`.
- **Model picker.** Context size and reasoning, vision and tools badges on every model. New sessions start on a free model, and Manage Models opens with its providers collapsed.
- **About OpenCode Rig.** A settings page below About with Rig's version, the OpenCode release it is based on, and this list.

### How Rig lives beside OpenCode

You can install Rig and the official OpenCode app or CLI on the same machine.

- **Separate background server and history.** Rig runs its own server (port 29971) and keeps its sessions in `~/.local/share/opencode/opencode-rig.db`, so a newer official OpenCode never replaces Rig's server or upgrades its database. Logins and `opencode.json` config are shared.
- **Separate app data.** Rig's bundle ID is `ai.opencode.desktop.rig`, so its window settings are its own.
- **Its own updates.** Rig checks [this fork's releases](https://github.com/toshon-jennings/opencode-rig/releases), never OpenCode's. Because Rig is not signed with an Apple Developer ID, macOS cannot install updates in place; when one is out, Rig tells you, and its Download button opens the release page.

### Installation

Rig is a macOS desktop app for Apple Silicon, macOS 13 or later. Install it with Homebrew:

```bash
brew install --cask toshon-jennings/tap/oc-rig
```

Or download `opencode-desktop-mac-arm64.dmg` from the [latest release](https://github.com/toshon-jennings/opencode-rig/releases/latest), open it, and drag **OpenCode Rig** to Applications.

Rig is not notarized, so macOS blocks its first launch. Open **System Settings → Privacy & Security**, choose **Open Anyway** next to the message about OpenCode Rig, and confirm.

The install commands on [opencode.ai](https://opencode.ai), and `brew install opencode`, install upstream OpenCode, not Rig.

To build it yourself, see [CONTRIBUTING.md](./CONTRIBUTING.md); `packages/desktop` builds the app and `packages/cli` the server bundled inside it.

### Versioning

Rig numbers its releases on its own, currently `0.3.x`, so a Rig version can never be mistaken for an OpenCode one. The OpenCode release Rig is built on is `upstreamBase` in the root `package.json` (now `2.2.5`) and is shown on the About OpenCode Rig page.

### Documentation

Everything not listed above is upstream OpenCode; see [OpenCode's docs](https://opencode.ai/v2/docs). Issues with Rig go to [this repository](https://github.com/toshon-jennings/opencode-rig/issues).
