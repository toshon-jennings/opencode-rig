import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { buildFile, copyBuiltCliToResources, copyCliToResources, getCurrentCli, versionFile } from "./utils"

async function makeCliPackage(root: string, manifest: { version: string; build?: string }) {
  const cli = getCurrentCli()
  const pkgDir = join(root, cli.package.replace("@opencode/", ""))
  const binDir = join(pkgDir, "bin")
  const binName = cli.os === "win32" ? "opencode.exe" : "opencode"
  await mkdir(binDir, { recursive: true })
  await writeFile(join(binDir, binName), "#!/bin/sh\nexit 0\n")
  await writeFile(join(pkgDir, "package.json"), JSON.stringify({ name: cli.package, ...manifest }))
  const dest = join(root, "resources", cli.os === "win32" ? "opencode-cli.exe" : "opencode-cli")
  await mkdir(join(root, "resources"), { recursive: true })

  return { pkgDir, dest }
}

describe("copyBuiltCliToResources", () => {
  test("rejects an older local CLI package whose manifest lacks a build identity", async () => {
    const root = await mkdtemp(join(tmpdir(), "opencode-desktop-cli-pkg-"))

    try {
      const { dest } = await makeCliPackage(root, { version: "2.2.5" })

      await expect(copyBuiltCliToResources(root, dest)).rejects.toThrow("Bundled CLI package has no build identity")
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("writes version and build metadata for a local CLI package with a build identity", async () => {
    const root = await mkdtemp(join(tmpdir(), "opencode-desktop-cli-pkg-"))

    try {
      const { dest } = await makeCliPackage(root, { version: "2.2.5", build: "build-abc123" })
      await copyBuiltCliToResources(root, dest)

      expect(await readFile(versionFile(dest), "utf8")).toBe("2.2.5")
      expect(await readFile(buildFile(dest), "utf8")).toBe("build-abc123")
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("allows downloaded development/beta CLI packages without a build field and removes stale build files", async () => {
    const root = await mkdtemp(join(tmpdir(), "opencode-desktop-cli-pkg-"))

    try {
      const { pkgDir, dest } = await makeCliPackage(root, { version: "0.0.0-dev-1" })
      await writeFile(buildFile(dest), "stale-local-build")

      await copyCliToResources(pkgDir, dest, { requireBuild: false })

      expect(await readFile(versionFile(dest), "utf8")).toBe("0.0.0-dev-1")
      expect(existsSync(buildFile(dest))).toBe(false)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
