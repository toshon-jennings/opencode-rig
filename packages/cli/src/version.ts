import { Option, Schema } from "effect"

declare const OPENCODE_VERSION: string
declare const OPENCODE_BUILD: string
declare const OPENCODE_CHANNEL: string
declare const OPENCODE_SERVICE_CHANNEL: string
declare const OPENCODE_ARTIFACT: string
declare const OPENCODE_RELEASE_HIGHLIGHTS: string

const version = typeof OPENCODE_VERSION === "string" ? OPENCODE_VERSION : "local"
const build = typeof OPENCODE_BUILD === "string" && OPENCODE_BUILD ? OPENCODE_BUILD : undefined
const channel = typeof OPENCODE_CHANNEL === "string" ? OPENCODE_CHANNEL : "local"
// Rig reports the upstream channel to providers but keeps its own background service, port and database, so the
// official CLI cannot replace its server.
const serviceChannel = typeof OPENCODE_SERVICE_CHANNEL === "string" ? OPENCODE_SERVICE_CHANNEL : channel
const artifact = typeof OPENCODE_ARTIFACT === "string" ? OPENCODE_ARTIFACT : "cli"
// Stable release builds embed the release notes' Highlights; every other build has none.
const highlights =
  typeof OPENCODE_RELEASE_HIGHLIGHTS === "string"
    ? Option.getOrElse(
        Schema.decodeUnknownOption(
          Schema.fromJsonString(Schema.Array(Schema.Struct({ title: Schema.String, body: Schema.String }))),
        )(OPENCODE_RELEASE_HIGHLIGHTS),
        () => [],
      )
    : []

export {
  version as OPENCODE_VERSION,
  build as OPENCODE_BUILD,
  channel as OPENCODE_CHANNEL,
  serviceChannel as OPENCODE_SERVICE_CHANNEL,
  artifact as OPENCODE_ARTIFACT,
  highlights as OPENCODE_HIGHLIGHTS,
}
export const OPENCODE_LOCAL = channel === "local"
