import { readFileSync } from "node:fs"
import path from "node:path"
import { app } from "electron"
import type { Endpoint } from "@opencode/client/service"
import { CHANNEL } from "../constants"

// The main thread idles between showing the first window and evaluating the main bundle, waiting
// for the renderer's asset requests. That slot is long enough to find out whether a compatible
// background service is already running, so the renderer's first data request is not the first
// moment anyone asks. The probe only looks; a service that has to be started waits for the layers,
// which set the environment the CLI expects.
let probe: Promise<Endpoint | undefined> | undefined

export function startSidecarProbe() {
  if (!app.isPackaged) return
  const version = CHANNEL === "beta" ? undefined : bundledVersion()
  const build = CHANNEL === "beta" ? undefined : bundledBuild()

  if (version === "") return
  probe = import("@opencode/client/service")
    .then(({ Service }) => Service.discover({ file: registrationFile(), version, build }))
    .catch(() => undefined)
}

export function sidecarProbe() {
  return probe ?? Promise.resolve(undefined)
}

// The bundled CLI registers its background service under its own service channel ("rig", set in
// packages/cli/script/build.ts), so the official CLI's service.json never points Rig at a server without Rig's routes.
export function registrationFile() {
  if (process.env.OPENCODE_DESKTOP_SERVER_CHANNEL === "local") return stateFile("service-local.json")

  if (app.isPackaged) return stateFile("service-rig.json")

  return undefined
}

function stateFile(name: string) {
  return path.join(process.env.XDG_STATE_HOME ?? path.join(app.getPath("home"), ".local", "state"), "opencode", name)
}

function bundledVersion() {
  try {
    return readFileSync(path.join(process.resourcesPath, "opencode-cli.version"), "utf8").trim()
  } catch {
    return ""
  }
}

function bundledBuild() {
  try {
    return readFileSync(path.join(process.resourcesPath, "opencode-cli.build"), "utf8").trim() || undefined
  } catch {
    return undefined
  }
}
