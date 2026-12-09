import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { mkdtempSync, writeFileSync, rmSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { resolveCredentials } from "../src/config.js"

let dir: string
let file: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "mpcfg-")); file = join(dir, "config.json") })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("resolveCredentials", () => {
  it("the environment wins over the CLI config", () => {
    writeFileSync(file, JSON.stringify({ api_key: "mp_file" }))
    expect(resolveCredentials({ MEMOPAPER_API_KEY: "mp_env" }, file)).toEqual({ apiKey: "mp_env", apiUrl: "https://memopaper.dev", source: "env" })
  })
  it("falls back to the file written by `memopaper login`", () => {
    writeFileSync(file, JSON.stringify({ api_key: "mp_file", api_url: "https://self.host" }))
    expect(resolveCredentials({}, file)).toEqual({ apiKey: "mp_file", apiUrl: "https://self.host", source: "cli-config" })
  })
  it("MEMOPAPER_API_URL still overrides the file's url", () => {
    writeFileSync(file, JSON.stringify({ api_key: "mp_file", api_url: "https://self.host" }))
    expect(resolveCredentials({ MEMOPAPER_API_URL: "http://localhost:3000" }, file).apiUrl).toBe("http://localhost:3000")
  })
  it.each([
    ["missing file", null],
    ["empty key", JSON.stringify({ api_key: "" })],
    ["non-string key", JSON.stringify({ api_key: 5 })],
    ["invalid json", "{nope"],
  ])("no credentials for %s", (_n, content) => {
    if (content !== null) writeFileSync(file, content)
    expect(resolveCredentials({}, file).source).toBe("none")
  })
})
