# Local images in Rig terminals

Click an image path in shell output to open it in Rig’s file viewer. **Use Cmd+Click on macOS** (Ctrl+Click on other platforms) when a terminal app handles clicks itself. Click the original terminal tab to go straight back. Opening the same path again selects its existing file tab.

## Try it

Shipped in OpenCode Rig v0.3.9 (including local-host OSC 8 links from embedded agents such as Codex, percent-encoded relative Markdown destinations, and per-build server handoff). In a new Rig terminal, run each command separately. They only change this shell’s directory and print text.

1. Switch to DockRig, even if the open Rig project is elsewhere.

```sh
cd ~/Developer/DockRig
```

2. Print a Markdown link. Click either the label or destination, then click the terminal tab again.

```sh
printf '%s\n' '[DockRig.png](Assets/DockRig.png)'
```

3. Print an absolute path and an OSC 8 hyperlink. Try Cmd+Click on each. All three should select the same image tab.

```sh
printf '%s\n' "$PWD/Assets/DockRig.png"
```

```sh
printf '\033]8;;file://%s/Assets/DockRig.png\007View artwork\033]8;;\007\n' "$PWD"
```

4. Try a nonexistent image. Rig should report a read error and keep the terminal selected.

```sh
printf '%s\n' 'Assets/no-such-image.png'
```

5. In an agent with mouse reporting enabled, use Cmd+Click on an image path. An ordinary click still belongs to the agent. Drag to select text, copy and paste as usual. Ctrl+Cmd+P remains the file picker.

## How it works

Ghostty sends mouse reports on mouse down and up, before the browser fires click. The terminal captures those events for a modified image click. It reads the clicked canvas cell, including the scrollback offset, and prefers its OSC 8 destination over printed text. Plain clicks open images when mouse reporting is off and there is no selection. Web links keep the external handler.

The terminal plugin uses the shared artifact registry to recognize images and SVG. It asks the existing persistent PTY endpoint for the clicked terminal’s directory when a target is relative. The server checks the foreground process group on macOS and Linux. It uses process IDs with fixed system tools or procfs. No link text is executed or sent as terminal input.

The file plugin resolves the absolute target, loads it through Rig’s normal file API and selects the path’s tab. Existing read errors and decode fallbacks apply. The terminal remains mounted. For future formats, extend the allowed artifact kinds in `packages/gui-plugins/src/terminal/links.ts` and test how the file plugin routes each kind.

## Limits

- Rig can read visible paths, literal Markdown and OSC 8 targets. If an agent draws only a label and stores the real destination privately, Rig cannot recover it. A visible filename alone is relative to the current terminal directory. Use a printed path or the file picker when the directory is missing.
- Relative links use the directory **at click time**. An older server, unavailable process metadata, or an unsupported OS falls back to the PTY launch directory. A remote shell inside SSH or a container can have a different filesystem. The path must be accessible to Rig’s connected server.
- Use quotes, Markdown, escaped spaces or a file URL for paths with spaces in prose. Ghostty does not expose soft-wrap flags for historical rows. A long plain path split across scrollback rows may need an OSC 8 link. Home shorthand and network shares are excluded.
- PNG, JPEG, WebP, GIF, SVG, HEIC and other registered images route to the same viewer. Decoding depends on the runtime. HEIC and TIFF in particular may show the existing binary fallback. This change adds no codecs.
- While the terminal is hidden its process keeps running. New output or a server resize can move the viewport as usual.

## Automated check

From the repository root, run the terminal regression in isolated Chromium with the built app and simulated PTYs. The permanent test uses a repository PNG so it works without DockRig.

```sh
cd packages/app && PLAYWRIGHT_PORT=3295 PLAYWRIGHT_BUILD=1 bunx playwright test e2e/regression/terminal.spec.ts -g 'terminal image links'
```
