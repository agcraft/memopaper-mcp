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

// ── memo_add ──
server.tool(
  "memo_add",
  "Save a memo",
  {
    text: textSchema.describe("Memo content (max 2048 bytes)"),
    group: groupSchema.describe("Group name (default: inbox)"),
    visibility: z.enum(["private", "public"]).optional().describe("Visibility (default: private)"),
  },
  async ({ text, group, visibility }) => {
    try {
      const memo = await client.create({ text, group, visibility })
      return { content: [{ type: "text" as const, text: `✓ saved [@${memo.group}] ${memo.id.slice(0, 8)}` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_latest ──
server.tool(
  "memo_latest",
  "Get the most recent memo",
  {
    group: groupSchema.describe("Group filter"),
    visibility: z.enum(["private", "public"]).optional().describe("Visibility filter"),
  },
  async ({ group, visibility }) => {
    try {
      const result = await client.list({ group, visibility, limit: 1 })
      if (!result.data[0]) return { content: [{ type: "text" as const, text: "No memos" }] }
      return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_oldest ──
server.tool(
  "memo_oldest",
  "Get the oldest memo",
  {
    group: groupSchema.describe("Group filter"),
    visibility: z.enum(["private", "public"]).optional().describe("Visibility filter"),
  },
  async ({ group, visibility }) => {
    try {
      const result = await client.list({ group, visibility, limit: 1, order: "asc" })
      if (!result.data[0]) return { content: [{ type: "text" as const, text: "No memos" }] }
      return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_list ──
server.tool(
  "memo_list",
  "List memos",
  {
    group: groupSchema.describe("Group filter"),
    visibility: z.enum(["private", "public"]).optional().describe("Visibility filter"),
    limit: z.number().int().min(1).max(100).optional().describe("Max count (default: 20)"),
  },
  async ({ group, visibility, limit }) => {
    try {
      const result = await client.list({ group, visibility, limit })
      if (result.data.length === 0) return { content: [{ type: "text" as const, text: "No memos" }] }
      const lines = result.data.map((m, i) =>
        `${i + 1}. [@${m.group}] ${m.text.slice(0, 80)}${m.text.length > 80 ? "…" : ""} (${m.id.slice(0, 8)})`
      )
      return { content: [{ type: "text" as const, text: `${lines.join("\n")}\n\nTotal: ${result.total}` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_get ──
server.tool(
  "memo_get",
  "Get a memo by UUID",
  {
    uuid: z.string().uuid().describe("Memo UUID"),
  },
  async ({ uuid }) => {
    try {
      const m = await client.get(uuid)
      return { content: [{ type: "text" as const, text: memoText(m) }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_get_nth ──
server.tool(
  "memo_get_nth",
  "Get the Nth most recent memo (1=latest). Group filter optional.",
  {
    index: z.number().int().min(1).max(10000).describe("1-based index (1=latest)"),
    group: groupSchema.describe("Group filter"),
  },
  async ({ index, group }) => {
    try {
      const result = await client.list({ group, limit: 1, offset: index - 1 })
      if (!result.data[0]) {
        return { content: [{ type: "text" as const, text: `No memo at index ${index}` }] }
      }
      return { content: [{ type: "text" as const, text: memoText(result.data[0]) }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_pop ──
server.tool(
  "memo_pop",
  "Pop the latest memo (destructive)",
  {
    group: groupSchema.describe("Group filter"),
  },
  async ({ group }) => {
    try {
      const m = await client.pop(group)
      return { content: [{ type: "text" as const, text: `${memoText(m)}\n— deleted` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_delete ──
server.tool(
  "memo_delete",
  "Delete a memo by UUID (destructive)",
  {
    uuid: z.string().uuid().describe("Memo UUID"),
  },
  async ({ uuid }) => {
    try {
      await client.delete(uuid)
      return { content: [{ type: "text" as const, text: `deleted (${uuid.slice(0, 8)})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_stats ──
server.tool(
  "memo_stats",
  "Get memo count — total and per group",
  {},
  async () => {
    try {
      const stats = await client.stats()
      const lines = stats.groups.map((g) => `  @${g.group}: ${g.count}`)
      const text = [`Total: ${stats.total}`, ...lines].join("\n")
      return { content: [{ type: "text" as const, text }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_edit ──
server.tool(
  "memo_edit",
  "Edit a memo's text",
  {
    uuid: z.string().uuid().describe("Memo UUID"),
    text: textSchema.describe("New memo content (max 2048 bytes)"),
  },
  async ({ uuid, text }) => {
    try {
      const m = await client.edit(uuid, text)
      return { content: [{ type: "text" as const, text: `✓ updated [@${m.group}] ${m.id.slice(0, 8)}` }] }
    } catch (e) { return errResult(e) }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
