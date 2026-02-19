#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { MemoApiClient } from "./client.js"

const apiUrl = process.env.MEMOPAPER_API_URL
const apiKey = process.env.MEMOPAPER_API_KEY

if (!apiUrl || !apiKey) {
  process.stderr.write("MEMOPAPER_API_URL 또는 MEMOPAPER_API_KEY가 설정되지 않았습니다\n")
  process.exit(1)
}

const client = new MemoApiClient(apiUrl, apiKey)

const server = new McpServer({
  name: "memopaper",
  version: "1.0.0",
})

function errResult(e: unknown) {
  const message = e instanceof Error ? e.message : String(e)
  return { content: [{ type: "text" as const, text: message }], isError: true }
}

// ── memo_add ──
server.tool(
  "memo_add",
  "메모를 저장한다",
  {
    text: z.string().describe("메모 내용 (최대 2048바이트)"),
    group: z.string().optional().describe("그룹 이름 (기본: inbox)"),
    visibility: z.enum(["private", "public"]).optional().describe("공개 여부 (기본: private)"),
  },
  async ({ text, group, visibility }) => {
    try {
      const memo = await client.create({ text, group, visibility })
      return { content: [{ type: "text" as const, text: `✓ @${memo.group} [${memo.id.slice(0, 8)}] 저장됨` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_last ──
server.tool(
  "memo_last",
  "가장 최근 메모를 조회한다",
  {
    group: z.string().optional().describe("그룹 필터"),
    visibility: z.enum(["private", "public"]).optional().describe("공개 여부 필터"),
  },
  async ({ group, visibility }) => {
    try {
      const result = await client.list({ group, visibility, limit: 1 })
      if (!result.data[0]) return { content: [{ type: "text" as const, text: "메모가 없습니다" }] }
      const m = result.data[0]
      return { content: [{ type: "text" as const, text: `[${m.group}] ${m.text}\n(${m.id})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_first ──
server.tool(
  "memo_first",
  "가장 오래된 메모를 조회한다",
  {
    group: z.string().optional().describe("그룹 필터"),
    visibility: z.enum(["private", "public"]).optional().describe("공개 여부 필터"),
  },
  async ({ group, visibility }) => {
    try {
      const result = await client.list({ group, visibility, limit: 1, order: "asc" })
      if (!result.data[0]) return { content: [{ type: "text" as const, text: "메모가 없습니다" }] }
      const m = result.data[0]
      return { content: [{ type: "text" as const, text: `[@${m.group}] ${m.text}\n(${m.id})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_list ──
server.tool(
  "memo_list",
  "메모 목록을 조회한다",
  {
    group: z.string().optional().describe("그룹 필터"),
    visibility: z.enum(["private", "public"]).optional().describe("공개 여부 필터"),
    limit: z.number().int().min(1).max(100).optional().describe("최대 개수 (기본: 20)"),
  },
  async ({ group, visibility, limit }) => {
    try {
      const result = await client.list({ group, visibility, limit })
      if (result.data.length === 0) return { content: [{ type: "text" as const, text: "메모가 없습니다" }] }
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
  "UUID로 메모를 조회한다",
  {
    uuid: z.string().uuid().describe("메모 UUID"),
  },
  async ({ uuid }) => {
    try {
      const m = await client.get(uuid)
      return { content: [{ type: "text" as const, text: `[@${m.group}] ${m.text}\n(${m.id})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_get_nth ──
server.tool(
  "memo_get_nth",
  "N번째 최신 메모를 조회한다 (1=가장 최신). 그룹 지정 가능.",
  {
    index: z.number().int().min(1).describe("1부터 시작하는 인덱스 (1=최신)"),
    group: z.string().optional().describe("그룹 필터"),
  },
  async ({ index, group }) => {
    try {
      const result = await client.list({ group, limit: 1, offset: index - 1 })
      if (!result.data[0]) {
        return { content: [{ type: "text" as const, text: `${index}번째 메모가 없습니다` }] }
      }
      const m = result.data[0]
      return { content: [{ type: "text" as const, text: `[@${m.group}] ${m.text}\n(${m.id})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_pop ──
server.tool(
  "memo_pop",
  "최신 메모를 꺼내고 삭제한다 (파괴적 연산)",
  {
    group: z.string().optional().describe("그룹 필터"),
  },
  async ({ group }) => {
    try {
      const m = await client.pop(group)
      return { content: [{ type: "text" as const, text: `[@${m.group}] ${m.text}\n(${m.id}) — 삭제됨` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_delete ──
server.tool(
  "memo_delete",
  "UUID로 메모를 삭제한다 (파괴적 연산)",
  {
    uuid: z.string().uuid().describe("메모 UUID"),
  },
  async ({ uuid }) => {
    try {
      await client.delete(uuid)
      return { content: [{ type: "text" as const, text: `삭제됨 (${uuid.slice(0, 8)})` }] }
    } catch (e) { return errResult(e) }
  }
)

// ── memo_edit ──
server.tool(
  "memo_edit",
  "메모 텍스트를 수정한다",
  {
    uuid: z.string().uuid().describe("메모 UUID"),
    text: z.string().describe("새 메모 내용 (최대 2048바이트)"),
  },
  async ({ uuid, text }) => {
    try {
      const m = await client.edit(uuid, text)
      return { content: [{ type: "text" as const, text: `수정됨 [@${m.group}] ${m.text.slice(0, 80)} (${m.id.slice(0, 8)})` }] }
    } catch (e) { return errResult(e) }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
