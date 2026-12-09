import { existsSync, readFileSync } from "fs"
import { homedir } from "os"
import { join } from "path"

export interface Credentials {
  apiKey: string | undefined
  apiUrl: string
  /** where the key came from, for the startup log */
  source: "env" | "cli-config" | "none"
}

const DEFAULT_URL = "https://memopaper.dev"

/**
 * Environment variables win. Otherwise fall back to the file `memopaper login`
 * (or `init`) writes, so a logged-in machine needs no key in the MCP config.
 */
export function resolveCredentials(
  env: NodeJS.ProcessEnv = process.env,
  configPath = join(homedir(), ".memopaper", "config.json")
): Credentials {
  const envUrl = env.MEMOPAPER_API_URL
  if (env.MEMOPAPER_API_KEY) {
    return { apiKey: env.MEMOPAPER_API_KEY, apiUrl: envUrl ?? DEFAULT_URL, source: "env" }
  }
  try {
    if (existsSync(configPath)) {
      const raw = JSON.parse(readFileSync(configPath, "utf-8")) as { api_key?: unknown; api_url?: unknown }
      const key = typeof raw.api_key === "string" && raw.api_key ? raw.api_key : undefined
      if (key) {
        const url = typeof raw.api_url === "string" && raw.api_url ? raw.api_url : DEFAULT_URL
        return { apiKey: key, apiUrl: envUrl ?? url, source: "cli-config" }
      }
    }
  } catch {
    // unreadable config: treated as not logged in
  }
  return { apiKey: undefined, apiUrl: envUrl ?? DEFAULT_URL, source: "none" }
}
