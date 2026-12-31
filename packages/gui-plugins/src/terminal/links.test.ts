import { expect, test } from "bun:test"
import { imageTarget, terminalTarget } from "./links"

test.each([
  ["[DockRig.png](Assets/DockRig.png)", 2, "Assets/DockRig.png"],
  ["see [design](<../New Art/a (1).png>)", 23, "../New Art/a (1).png"],
  ["one.jpg and two.svg", 14, "two.svg"],
  ['see "New Art/file name.JPEG"', 17, "New Art/file name.JPEG"],
  ["./New Art/render 2.webp", 15, "./New Art/render 2.webp"],
  ["/tmp/a b.gif", 8, "/tmp/a b.gif"],
  ["open Assets/a\\ b.heic", 15, "Assets/a b.heic"],
  ["file://localhost/tmp/a%20b.avif", 16, "/tmp/a%20b.avif"],
  ["C:\\Art\\a.bmp", 6, "C:/Art/a.bmp"],
] as const)("selects the target under the pointer in %s", (line, index, expected) => {
  expect(imageTarget(terminalTarget(line, index) ?? "")).toBe(expected)
})

test.each([
  "https://example.com/photo.png",
  "[local.png](https://example.com/photo.png)",
  "file://server/share/photo.png",
  "file:////server/share/photo.png",
  "file:///%2Fhost/share/photo.png",
  "\\\\host\\share\\photo.png",
  "javascript:photo.png",
  "data:image/png;base64,abc.png",
  "notes.pdf",
])("leaves nonlocal and unsupported targets out of the image viewer: %s", (line) => {
  expect(imageTarget(terminalTarget(line, 2) ?? "")).toBeUndefined()
})
