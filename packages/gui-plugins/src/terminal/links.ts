import { artifactKind } from "@opencode/util/artifact"
import type { Terminal } from "ghostty-web"

// Explicit destinations own their whole label, even when the label looks like another file.
export function terminalTarget(line: string, index: number) {
  // A path printed alone can include unquoted spaces. In prose, require delimiters for those.
  const full = line.trim()
  const start = line.indexOf(full)

  if (
    /^(?:file:\/\/|(?:[a-z]:)?\/|\.{1,2}\/|[^\s:]+\/)/i.test(full) &&
    !/["'\x60<>]|\\ |\.\w+\s/.test(full) &&
    imageTarget(full) &&
    index >= start &&
    index < start + full.length
  )
    return full

  const tokens =
    /\[[^\]]*\]\((<[^>]+>|(?:[^()]|\([^()]*\))+)\)|["'`<]([^"'`<>]+)["'`>]|(?:[^\s"'<>\x60]+\\ )*[^\s"'<>\x60]+/gu

  for (const match of line.matchAll(tokens)) {
    if (index < match.index || index >= match.index + match[0].length) continue

    return (match[1] ?? match[2] ?? match[0].replace(/^[(\[]|[),.;:\]]+$/g, ""))
      .replace(/^<|>$/g, "")
      .replaceAll("\\ ", " ")
  }
}

export function imageTarget(raw: string) {
  const target = raw.replaceAll("\\", "/")
  const file = /^file:\/\//i.test(target)

  if (file && !/^file:\/\/(?:localhost)?\//i.test(target)) return

  if (!file && /^[a-z][a-z\d+.-]*:/i.test(target) && !/^[a-z]:\//i.test(target)) return

  const path = target
    .replace(/^file:\/\/(?:localhost)?/i, "")
    .replace(/^\/([a-z]:\/)/i, "$1")
    .split(/[?#]/, 1)[0]

  if (!path || path.startsWith("~") || path.startsWith("//") || /%2f|%5c|%00|%25/i.test(path)) return
  const kind = artifactKind(path)

  if (kind !== "image" && kind !== "svg") return

  return path
}

export function targetAt(term: Terminal, event: MouseEvent) {
  const canvas = term.element?.querySelector("canvas")
  const renderer = term.renderer
  const wasm = term.wasmTerm

  if (!canvas || !renderer || !wasm) return
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((event.clientX - rect.left) / renderer.charWidth)
  const y = Math.floor((event.clientY - rect.top) / renderer.charHeight)

  if (x < 0 || x >= term.cols || y < 0 || y >= term.rows) return

  const row = y - Math.floor(term.getViewportY())
  const absolute = wasm.getScrollbackLength() + row
  const buffer = term.buffer.active
  const line = buffer.getLine(absolute)

  if (!line) return

  if (line.getCell(x)?.getHyperlinkId()) {
    return row < 0 ? wasm.getScrollbackHyperlinkUri(absolute, x) : wasm.getHyperlinkUri(row, x)
  }

  // Keep cell offsets separate from JS string indices (wide characters and unpainted cells).
  const cells = Array.from({ length: line.length }, (_, col) => {
    const cell = line.getCell(col)

    return cell?.getChars() || (cell?.getWidth() === 0 ? "" : " ")
  })

  let text = cells.join("")
  let index = cells.slice(0, x).join("").length

  for (let i = absolute - 1; i >= 0 && text.length < 4096; i--) {
    const before = buffer.getLine(i)

    if (!before?.isWrapped) break
    const prefix = before.translateToString()

    text = prefix + text
    index += prefix.length
  }

  for (let i = absolute; buffer.getLine(i)?.isWrapped && text.length < 4096; i++) {
    text += buffer.getLine(i + 1)?.translateToString() ?? ""
  }

  return terminalTarget(text, index)
}
