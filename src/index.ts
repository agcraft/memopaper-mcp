#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { MemoApiClient, formatBytes, timeLeft } from "./client.js"

const apiUrl = process.env.MEMOPAPER_API_URL ?? "https://memopaper.dev"
const apiKey = process.env.MEMOPAPER_API_KEY

if (!apiKey) {
  process.stderr.write("MEMOPAPER_API_KEY is not set\n")
  process.exit(1)
}

const client = new MemoApiClient(apiUrl, apiKey)

const server = new McpServer({
  name: "memopaper",
  version: "2.0.0",
})

const groupSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, "Group name must be lowercase alphanumeric with hyphens/underscores, max 64 chars")
  .optional()

// Size limits are per plan and enforced by the server.
const textSchema = z.string().min(1, "Memo text must not be empty")

function memoText(m: { group: string; text: string; id: string; expires_at: string }): string {
  return `[@${m.group}] (${m.id}, ${timeLeft(m.expires_at)})\n---BEGIN MEMO---\n${m.text}\n---END MEMO---`
}

function formatTtl(seconds: number): string {
  if (seconds % 86400 === 0) return `${seconds / 86400}d`
  if (seconds % 3600 === 0) return `${seconds / 3600}h`
  return `${Math.round(seconds / 60)}m`
}

function errResult(e: unknown) {
  const raw = e instanceof Error ? e.message : String(e)
  const message = raw.length > 200 ? raw.slice(0, 200) + "…" : raw
  return { content: [{ type: "text" as const, text: message }], isError: true }
}

server.tool(
  "memo",
  `Terminal-to-terminal clipboard: push text (Markdown) here, pop it on another of the user's machines.
Memos are ephemeral — they expire on their own (1 hour on the free plan) and the free plan keeps at most 10
(pushing an 11th drops the oldest) and 1 MB total. Groups other than "inbox" require a paid plan.

Actions and required parameters:
  push    : text(req), group        (alias: add)
  list    : group, limit
  get     : uuid(req)
  get_nth : index(req, 1=latest), group
  latest  : group
  oldest  : group
  pop     : group  — read + delete latest (destructive)
  delete  : uuid(req)  (destructive)
  stats   : (no params) — usage vs. plan quota`,
  {
    action: z.enum(["push", "add", "list", "get", "get_nth", "latest", "oldest", "pop", "delete", "stats"]),
    text: textSchema.optional().describe("Memo content (Markdown). Required for: push"),
    uuid: z.string().uuid().optional().describe("Memo UUID. Required for: get, delete"),
    index: z.number().int().min(1).max(50).optional().describe("1-based index (1=latest). Required for: get_nth"),
    group: groupSchema.describe("Group name filter/target (default: inbox; others need a paid plan)"),
    limit: z.number().int().min(1).max(50).optional().describe("Max results (default: 20). Used in: list"),
  },
  async ({ action, text, uuid, index, group, limit }) => {
    try {
      switch (action) {
        case "push":
        case "add": {
          if (!text) return errResult(new Error("text is required for push"))
          const memo = await client.create({ text, group })
          return { content: [{ type: "text" as const, text: `✓ pushed [@${memo.group}] ${memo.id} (${timeLeft(memo.expires_at)})` }] }
        }

        case "list": {
          const result = await client.list({ group, limit })
          if (result.data.length === 0) return { content: [{ type: "text" as const, text: "No memos" }] }
          const lines = result.data.map((m, i) =>
            `${i + 1}. [@${m.group}] (${m.id}, ${timeLeft(m.expires_at)}) ${m.text.slice(0, 80)}${m.text.length > 80 ? "…" : ""}`
          )
          return { content: [{ type: "text" as const, text: `${lines.join("\n")}\n\nTotal: ${result.total}` }] }
        }

        case "get": {
          if (!uuid) return errResult(new Error("uuid is required for get"))
          const m = await client.get(uuid)
          return { content: [{ type: "text" as const, text: memoText(m) }] }
        }

        case "get_nth": {
          if (!index) return errResult(new Error("index is required for get_nth"))
          const result = await client.list({ group, limit: 1, offset: index - 1 })
          if (!result.data[0]) return { content: [{ type: "text" as const, text: `No memo at index ${index}` }] }
          return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
        }

        case "latest": {
          const result = await client.list({ group, limit: 1 })
          if (!result.data[0]) return { content: [{ type: "text" as const, text: "No memos" }] }
          return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
        }

        case "oldest": {
          const result = await client.list({ group, limit: 1, order: "asc" })
          if (!result.data[0]) return { content: [{ type: "text" as const, text: "No memos" }] }
          return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
        }

        case "pop": {
          const m = await client.pop(group)
          return { content: [{ type: "text" as const, text: `${memoText(m)}\n— deleted` }] }
        }

        case "delete": {
          if (!uuid) return errResult(new Error("uuid is required for delete"))
          await client.delete(uuid)
          return { content: [{ type: "text" as const, text: `deleted (${uuid})` }] }
        }

        case "stats": {
          const s = await client.stats()
          const lines = [
            `Plan: ${s.plan} (memos expire after ${formatTtl(s.ttl_seconds)})`,
            `Memos: ${s.memos} / ${s.max_memos}`,
            `Storage: ${formatBytes(s.bytes)} / ${formatBytes(s.max_total_bytes)} (max ${formatBytes(s.max_memo_bytes)} per memo)`,
            ...s.groups.map((g) => `  @${g.group}: ${g.count}`),
          ]
          return { content: [{ type: "text" as const, text: lines.join("\n") }] }
        }
      }
    } catch (e) { return errResult(e) }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
