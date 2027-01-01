import type { DiscoverOptions } from "./service.js"

export function matchesVersion(version: string | undefined, options: DiscoverOptions) {
  if (options.version === undefined) return true
  if (version === undefined) return false
  if (typeof options.version === "function") return options.version(version)
  return version === options.version
}

export function matchesBuild(build: string | undefined, options: DiscoverOptions) {
  if (options.build === undefined) return true
  return build === options.build
}
