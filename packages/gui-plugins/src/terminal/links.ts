import { artifactKind } from "@opencode/util/artifact"

// Explicit destinations own their whole label, even when the label looks like another file.
export function terminalTarget(line: string, index: number, localHost?: string) {
  // A path printed alone can include unquoted spaces. In prose, require delimiters for those.
  const full = line.trim()
  const start = line.indexOf(full)

  if (
    /^(?:file:\/\/|(?:[a-z]:)?\/|\.{1,2}\/|[^\s:]+\/)/i.test(full) &&
    !/["'\x60<>]|\\ |\.\w+\s/.test(full) &&
    imageTarget(full, localHost) &&
    index >= start &&
    index < start + full.length
  )
    return full

  const tokens =
    /\[[^\]]*\]\((<[^>]+>|(?:[^()]|\([^()]*\))+)\)|["'`<]([^"'`<>]+)["'`>]|(?:[^\s"'<>\x60]+\\ )*[^\s"'<>\x60]+/gu

  for (const match of line.matchAll(tokens)) {
    if (index < match.index || index >= match.index + match[0].length) continue

    const raw = (match[1] ?? match[2] ?? match[0].replace(/^[(\[]|[),.;:\]]+$/g, ""))
      .replace(/^<|>$/g, "")
      .replaceAll("\\ ", " ")

    // Decode percent-encoded Markdown destinations once at this boundary; file:// URLs decode in imageTarget.
    if (match[1] !== undefined && !/^file:\/\//i.test(raw)) return decodeMarkdownDestination(raw)

    return raw
  }
}

export function imageTarget(raw: string, localHost?: string) {
  const target = raw.replaceAll("\\", "/")
  const file = /^file:\/\//i.test(target)

  if (file) {
    const match = /^file:\/\/([^/]*)\//i.exec(target)

    if (!match || !isLocalFileHost(match[1] ?? "", localHost)) return
  }

  if (!file && /^[a-z][a-z\d+.-]*:/i.test(target) && !/^[a-z]:\//i.test(target)) return

  const stripped = file
    ? target
        .replace(/^file:\/\/[^/]*/i, "")
        .replace(/^\/([a-z]:\/)/i, "$1")
        .split(/[?#]/, 1)[0]
    : target.replace(/^\/([a-z]:\/)/i, "$1")

  if (!stripped || stripped.startsWith("~") || stripped.startsWith("//")) return

  if (file && /%2f|%5c|%00/i.test(stripped)) return

  const path = file ? decodeFilePath(stripped) : stripped

  if (!path || path.startsWith("~") || path.startsWith("//") || path.includes("\\")) return
  const kind = artifactKind(path)

  if (kind !== "image" && kind !== "svg") return

  return path
}

function decodeMarkdownDestination(raw: string) {
  const withoutFragment = raw.replace(/(\.[a-z0-9]+)#[^/.]*$/i, "$1")

  if (/%2f|%5c|%00/i.test(withoutFragment)) return undefined

  if (!/%[0-9a-f]{2}/i.test(withoutFragment)) return withoutFragment

  return decodeFilePath(withoutFragment)
}

function isLocalFileHost(host: string, localHost?: string) {
  const candidate = normalizeHost(host)

  if (!candidate || candidate === "localhost") return true

  if (!localHost) return false

  const local = normalizeHost(localHost)

  if (!local) return false

  if (candidate === local) return true

  const candidateShort = candidate.replace(/\.local$/, "")
  const localShort = local.replace(/\.local$/, "")

  return !candidateShort.includes(".") && !localShort.includes(".") && candidateShort === localShort
}

function normalizeHost(value: string) {
  return value.trim().toLowerCase().replace(/\.$/, "")
}

function decodeFilePath(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return undefined
  }
}

type TargetCell = {
  getHyperlinkId(): number
  getChars(): string
  getWidth(): number
}

type TargetLine = {
  readonly length: number
  readonly isWrapped: boolean
  getCell(col: number): TargetCell | undefined
  translateToString(): string
}

type TargetTerminal = {
  readonly cols: number
  readonly rows: number
  readonly element?: { querySelector(selector: "canvas"): { getBoundingClientRect(): { left: number; top: number } } | null }
  readonly renderer?: { readonly charWidth: number; readonly charHeight: number }
  readonly wasmTerm?: {
    getScrollbackLength(): number
    getHyperlinkUri(row: number, col: number): string | null
    getScrollbackHyperlinkUri(row: number, col: number): string | null
  }
  getViewportY(): number
  readonly buffer: {
    readonly active: {
      readonly type: string
      getLine(index: number): TargetLine | undefined
    }
  }
}

export function targetAt(term: TargetTerminal, event: Pick<MouseEvent, "clientX" | "clientY">, localHost?: string) {
  const canvas = term.element?.querySelector("canvas")
  const renderer = term.renderer
  const wasm = term.wasmTerm

  if (!canvas || !renderer || !wasm) return
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((event.clientX - rect.left) / renderer.charWidth)
  const y = Math.floor((event.clientY - rect.top) / renderer.charHeight)

  if (x < 0 || x >= term.cols || y < 0 || y >= term.rows) return

  const buffer = term.buffer.active
  const alternate = buffer.type === "alternate"
  const row = alternate ? y : y - Math.floor(term.getViewportY())
  const absolute = alternate ? y : wasm.getScrollbackLength() + row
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

  return terminalTarget(text, index, localHost)
}
