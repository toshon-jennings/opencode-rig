import { Predicate } from "effect"
import type { IDisposable, ITerminalOptions, Terminal } from "ghostty-web"

export const disposeIfDisposable = (value: IDisposable) => {
  if (Predicate.isFunction(value.dispose)) value.dispose()
}

export const setOptionIfSupported = <K extends keyof ITerminalOptions>(
  value: Terminal,
  key: K,
  next: ITerminalOptions[K],
) => {
  if (Predicate.isFunction(value.setOption)) value.setOption(key, next)
}

// Test the private hooks against the public surface, so their presence is checked at runtime.
type PublicTerminal = Pick<Terminal, keyof Terminal>

export const getHoveredLinkText = (term: PublicTerminal) => {
  if (!Predicate.hasProperty(term, "currentHoveredLink")) return
  const link = term.currentHoveredLink

  if (Predicate.hasProperty(link, "text") && Predicate.isString(link.text)) return link.text
}

// The pinned ghostty-web build exposes these hooks at runtime only. If either
// disappears, leave its normal loop alone so a pane can never get stuck paused.
export function setTerminalPainting(term: PublicTerminal, visible: boolean) {
  if (!Predicate.hasProperty(term, "startRenderLoop") || !Predicate.hasProperty(term, "cancelRenderLoop")) return

  if (!Predicate.isFunction(term.startRenderLoop) || !Predicate.isFunction(term.cancelRenderLoop)) return

  if (visible) term.startRenderLoop()
  else term.cancelRenderLoop()
}
