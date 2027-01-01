import { describe, expect, test } from "bun:test"
import { keptStages, serviceBuild, serviceVersion, shouldRetryEnsure, stageName } from "./cli-version"

describe("cli-version", () => {
  test.each([
    { channel: "beta" as const, isolated: false, mode: "initial" as const, version: "0.0.0-beta-2", expected: undefined },
    { channel: "beta" as const, isolated: true, mode: "initial" as const, version: "0.0.0-beta-2", expected: "0.0.0-beta-2" },
    { channel: "prod" as const, isolated: false, mode: "initial" as const, version: "2.0.32", expected: "2.0.32" },
  ])("serviceVersion($channel, isolated=$isolated) -> $expected", (input) => {
    expect(serviceVersion(input)).toBe(input.expected)
  })

  test.each([
    { channel: "beta" as const, isolated: false, mode: "initial" as const, build: "abc123", expected: undefined },
    { channel: "beta" as const, isolated: true, mode: "initial" as const, build: "abc123", expected: "abc123" },
    { channel: "prod" as const, isolated: false, mode: "initial" as const, build: "abc123", expected: "abc123" },
    { channel: "prod" as const, isolated: false, mode: "reconnect" as const, build: "abc123", expected: undefined },
  ])("serviceBuild($channel, isolated=$isolated, mode=$mode) -> $expected", (input) => {
    expect(serviceBuild(input)).toBe(input.expected)
  })

  test("stageName distinguishes builds sharing a version and architecture", () => {
    expect(stageName("2.2.5", "arm64", "build-a")).toBe("2.2.5-arm64-build-a")
    expect(stageName("2.2.5", "arm64", "build-b")).toBe("2.2.5-arm64-build-b")
    expect(stageName("2.2.5", "arm64")).toBe("2.2.5-arm64")
  })

  test.each([
    { bundled: "0.0.0-beta-2", running: "0.0.0-beta-1", expected: ["0.0.0-beta-2-arm64", "0.0.0-beta-1-arm64"] },
    { bundled: "0.0.0-beta-2", running: "0.0.0-beta-2", expected: ["0.0.0-beta-2-arm64"] },
    { bundled: "2.0.32", running: undefined, expected: ["2.0.32-arm64"] },
  ])("keptStages($bundled, $running)", (input) => {
    expect(keptStages(input.bundled, input.running, "arm64")).toEqual(input.expected)
  })

  test("keptStages preserves both same-version builds during adoption or rollback", () => {
    expect(keptStages("2.2.5", "2.2.5", "arm64", "build-b", "build-a")).toEqual([
      "2.2.5-arm64-build-b",
      "2.2.5-arm64-build-a",
    ])
    expect(keptStages("2.2.5", "2.2.5", "arm64", "build-b", undefined)).toEqual([
      "2.2.5-arm64-build-b",
      "2.2.5-arm64",
    ])
    expect(keptStages("2.2.5", "2.2.5", "arm64", "build-b", "build-b")).toEqual(["2.2.5-arm64-build-b"])
  })

  test.each([
    { version: undefined, message: "Background service failed to start", expected: true },
    { version: undefined, message: "Timed out waiting for the background service to start", expected: true },
    {
      version: undefined,
      message: "Background service uses an incompatible health protocol. Update this client or explicitly restart the service.",
      expected: false,
    },
    { version: "2.0.32", message: "Background service failed to start", expected: false },
  ])("shouldRetryEnsure($version, $message) -> $expected", (input) => {
    expect(shouldRetryEnsure(input.version, input.message)).toBe(input.expected)
  })
})
