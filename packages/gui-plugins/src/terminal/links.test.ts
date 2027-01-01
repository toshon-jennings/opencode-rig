import { expect, test } from "bun:test"
import { imageTarget, targetAt, terminalTarget } from "./links"

test.each([
  ["[DockRig.png](Assets/DockRig.png)", 2, "Assets/DockRig.png"],
  ["[Dock Rig.png](Assets/Dock%20Rig.png)", 2, "Assets/Dock Rig.png"],
  ["[a#b.png](Assets/a%23b.png)", 2, "Assets/a#b.png"],
  ["[a#b.png](Assets/a%23b.png#frag)", 2, "Assets/a#b.png"],
  ["[what?.png](Assets/what%3F.png)", 2, "Assets/what?.png"],
  ["[100%.png](Assets/100%25.png)", 2, "Assets/100%.png"],
  ["[a%20b.png](Assets/a%2520b.png)", 2, "Assets/a%20b.png"],
  ["[100%](Assets/100%.png)", 2, "Assets/100%.png"],
  ["[a#b.png](Assets/a#b.png)", 2, "Assets/a#b.png"],
  [
    "[DockRig.png](file:///Users/toshonjennings/Developer/DockRig/Assets/DockRig.png)",
    2,
    "/Users/toshonjennings/Developer/DockRig/Assets/DockRig.png",
  ],
  ["[a%20b.png](file:///tmp/a%2520b.png)", 2, "/tmp/a%20b.png"],
  ["see [design](<../New Art/a (1).png>)", 23, "../New Art/a (1).png"],
  ["one.jpg and two.svg", 14, "two.svg"],
  ['see "New Art/file name.JPEG"', 17, "New Art/file name.JPEG"],
  ["./New Art/render 2.webp", 15, "./New Art/render 2.webp"],
  ["/tmp/a b.gif", 8, "/tmp/a b.gif"],
  ["open Assets/a\\ b.heic", 15, "Assets/a b.heic"],
  ["Assets/a#b.png", 8, "Assets/a#b.png"],
  ["Assets/what?.png", 8, "Assets/what?.png"],
  ["Assets/100%25.png", 8, "Assets/100%25.png"],
  ["Assets/100%.png", 8, "Assets/100%.png"],
  ["file://localhost/tmp/a%20b.avif", 16, "/tmp/a b.avif"],
  ["C:\\Art\\a.bmp", 6, "C:/Art/a.bmp"],
] as const)("selects the target under the pointer in %s", (line, index, expected) => {
  expect(imageTarget(terminalTarget(line, index) ?? "")).toBe(expected)
})

test.each([
  [
    "file://macbookpro2.local/Users/me/DockRig/Assets/DockRig.png",
    "MacBookPro2.local",
    "/Users/me/DockRig/Assets/DockRig.png",
  ],
  ["file://macbookpro2/Users/me/New%20Art/DockRig.png", "MacBookPro2.local", "/Users/me/New Art/DockRig.png"],
  ["file://macbookpro2.local/Users/me/a%23b.png", "MacBookPro2.local", "/Users/me/a#b.png"],
  ["file:///Users/me/a%23b.png#frag", "MacBookPro2.local", "/Users/me/a#b.png"],
  ["file://macbookpro2.local/Users/me/DockRig.svg", "macbookpro2", "/Users/me/DockRig.svg"],
  ["file://localhost/Users/me/DockRig.png", "MacBookPro2.local", "/Users/me/DockRig.png"],
] as const)("accepts local-host OSC 8 file URL %s when server host is %s", (uri, host, expected) => {
  expect(imageTarget(uri, host)).toBe(expected)
})

test.each([
  "https://example.com/photo.png",
  "[local.png](https://example.com/photo.png)",
  "file://server/share/photo.png",
  "file://other.local/Users/me/photo.png",
  "file:////server/share/photo.png",
  "file:///%2Fhost/share/photo.png",
  "[bad](Assets/%2Fetc/photo.png)",
  "[bad](Assets/%5Cetc/photo.png)",
  "file://macbookpro2.local/tmp/%ZZ.png",
  "\\\\host\\share\\photo.png",
  "javascript:photo.png",
  "data:image/png;base64,abc.png",
  "notes.pdf",
])("leaves nonlocal and unsupported targets out of the image viewer: %s", (line) => {
  expect(imageTarget(terminalTarget(line, 2, "MacBookPro2.local") ?? "", "MacBookPro2.local")).toBeUndefined()
})

test("rejects local-host file URL when server hostname is unknown", () => {
  expect(imageTarget("file://macbookpro2.local/Users/me/DockRig.png")).toBeUndefined()
})

test("targetAt resolves OSC 8 URI on alternate screen even if viewportY is non-zero", () => {
  const uri = "file://macbookpro2.local/Users/me/DockRig/Assets/DockRig.png"

  const fakeTerm = {
    cols: 80,
    rows: 24,
    element: {
      querySelector: () => ({
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      }),
    },
    renderer: { charWidth: 10, charHeight: 20 },
    wasmTerm: {
      getScrollbackLength: () => 50,
      getHyperlinkUri: (row: number, col: number) => (row === 2 && col === 3 ? uri : null),
      getScrollbackHyperlinkUri: () => null,
    },
    getViewportY: () => 5,
    buffer: {
      active: {
        type: "alternate",
        getLine: (row: number) =>
          row === 2
            ? {
                length: 11,
                isWrapped: false,
                getCell: (col: number) => ({
                  getHyperlinkId: () => (col === 3 ? 1 : 0),
                  getChars: () => "DockRig.png"[col] ?? "",
                  getWidth: () => 1,
                }),
                translateToString: () => "DockRig.png",
              }
            : undefined,
      },
    },
  }

  const event = { clientX: 35, clientY: 45 }
  expect(targetAt(fakeTerm, event, "MacBookPro2.local")).toBe(uri)
  expect(imageTarget(targetAt(fakeTerm, event, "MacBookPro2.local") ?? "", "MacBookPro2.local")).toBe(
    "/Users/me/DockRig/Assets/DockRig.png",
  )
})
