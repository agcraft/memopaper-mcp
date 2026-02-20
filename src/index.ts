#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { MemoApiClient } from "./client.js"

const apiUrl = process.env.MEMOPAPER_API_URL
const apiKey = process.env.MEMOPAPER_API_KEY

if (!apiUrl || !apiKey) {
  process.stderr.write("MEMOPAPER_API_URL or MEMOPAPER_API_KEY is not set\n")
  process.exit(1)
}

const client = new MemoApiClient(apiUrl, apiKey)

const server = new McpServer({
  name: "memopaper",
  version: "1.0.0",
})

const groupSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, "Group name must be lowercase alphanumeric with hyphens/underscores, max 64 chars")
  .optional()

const textSchema = z
  .string()
  .min(1, "Memo text must not be empty")
  .refine((s) => Buffer.byteLength(s, "utf-8") <= 2048, "Memo text exceeds 2048 bytes")

function memoText(m: { group: string; text: string; id: string }): string {
  return `[@${m.group}] (${m.id})\n---BEGIN MEMO---\n${m.text}\n---END MEMO---`
}

function errResult(e: unknown) {
  const raw = e instanceof Error ? e.message : String(e)
  const message = raw.length > 200 ? raw.slice(0, 200) + "…" : raw
  return { content: [{ type: "text" as const, text: message }], isError: true }
}

server.tool(
  "memo",
  `Save a memo or manage existing ones.

Actions and required parameters:
  add     : text(req), group, visibility
  list    : group, visibility, limit
  get     : uuid(req)
  get_nth : index(req, 1=latest), group
  latest  : group, visibility
  oldest  : group, visibility
  pop     : group  — read + delete latest (destructive)
  delete  : uuid(req)  (destructive)
  edit    : uuid(req), text(req)
  stats   : (no params) — total and per-group count`,
  {
    action: z.enum(["add", "list", "get", "get_nth", "latest", "oldest", "pop", "delete", "edit", "stats"]),
    text: textSchema.optional().describe("Memo content (max 2048 bytes). Required for: add, edit"),
    uuid: z.string().uuid().optional().describe("Memo UUID. Required for: get, delete, edit"),
    index: z.number().int().min(1).max(10000).optional().describe("1-based index (1=latest). Required for: get_nth"),
    group: groupSchema.describe("Group name filter/target (default: inbox)"),
    visibility: z.enum(["private", "public"]).optional().describe("Visibility. Used in: add, list, latest, oldest"),
    limit: z.number().int().min(1).max(100).optional().describe("Max results (default: 20). Used in: list"),
  },
  async ({ action, text, uuid, index, group, visibility, limit }) => {
    try {
      switch (action) {
        case "add": {
          if (!text) return errResult(new Error("text is required for add"))
          const memo = await client.create({ text, group, visibility })
          return { content: [{ type: "text" as const, text: `✓ saved [@${memo.group}] ${memo.id.slice(0, 8)}` }] }
        }

        case "list": {
          const result = await client.list({ group, visibility, limit })
          if (result.data.length === 0) return { content: [{ type: "text" as const, text: "No memos" }] }
          const lines = result.data.map((m, i) =>
            `${i + 1}. [@${m.group}] ${m.text.slice(0, 80)}${m.text.length > 80 ? "…" : ""} (${m.id.slice(0, 8)})`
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
          const result = await client.list({ group, visibility, limit: 1 })
          if (!result.data[0]) return { content: [{ type: "text" as const, text: "No memos" }] }
          return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
        }

        case "oldest": {
          const result = await client.list({ group, visibility, limit: 1, order: "asc" })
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
          return { content: [{ type: "text" as const, text: `deleted (${uuid.slice(0, 8)})` }] }
        }

        case "edit": {
          if (!uuid) return errResult(new Error("uuid is required for edit"))
          if (!text) return errResult(new Error("text is required for edit"))
          const m = await client.edit(uuid, text)
          return { content: [{ type: "text" as const, text: `✓ updated [@${m.group}] ${m.id.slice(0, 8)}` }] }
        }

        case "stats": {
          const stats = await client.stats()
          const lines = stats.groups.map((g) => `  @${g.group}: ${g.count}`)
          return { content: [{ type: "text" as const, text: [`Total: ${stats.total}`, ...lines].join("\n") }] }
        }
      }
    } catch (e) { return errResult(e) }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
