import { describe, it, expect, vi, beforeEach } from "vitest"

const mockFetch = vi.fn()
vi.stubGlobal("fetch", mockFetch)

import { MemoApiClient, timeLeft, formatBytes } from "../src/client.js"

const client = new MemoApiClient("http://localhost:3000", "mp_testkey")

function memo(id: string, text: string, group = "inbox") {
  return { id, text, group, from: null, size_bytes: text.length, created_at: "2026-12-09T00:00:00Z", expires_at: "2026-12-09T01:00:00Z" }
}

function mockResponse(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}

describe("MemoApiClient", () => {
  beforeEach(() => vi.clearAllMocks())

  it("create — POST /api/memos with Bearer header, no visibility", async () => {
    const sent = { status: "delivered", id: "11111111-1111-1111-1111-111111111111", delivered: 1, size_bytes: 2, expires_at: "2026-12-09T01:00:00Z" }
    mockResponse(sent, 201)
    const m = await client.create({ text: "hi" })
    expect(m).toEqual(sent)
    const [url, init] = mockFetch.mock.calls[0]!
    expect(url).toBe("http://localhost:3000/api/memos")
    expect(init.method).toBe("POST")
    expect(init.headers.Authorization).toBe("Bearer mp_testkey")
    expect(JSON.parse(init.body)).toEqual({ text: "hi" })
  })

  it("list — GET /api/memos?group=inbox", async () => {
    mockResponse({ data: [], total: 0 })
    await client.list({ group: "inbox" })
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining("group=inbox"), expect.any(Object))
  })

  it("list — passes offset (used by get_nth)", async () => {
    mockResponse({ data: [memo("22222222-2222-2222-2222-222222222222", "2nd")], total: 5 })
    const result = await client.list({ limit: 1, offset: 1 })
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining("offset=1"), expect.any(Object))
    expect(result.data[0]!.text).toBe("2nd")
  })

  it("pop — DELETE /api/memos/pop?group=deploy", async () => {
    mockResponse(memo("22222222-2222-2222-2222-222222222222", "popped", "deploy"))
    const m = await client.pop("deploy")
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/memos/pop?group=deploy"),
      expect.objectContaining({ method: "DELETE" })
    )
    expect(m.text).toBe("popped")
  })

  it("create — passes a user target and understands request_sent", async () => {
    mockResponse({ status: "request_sent" }, 202)
    expect(await client.create({ text: "hi", to: "@alice" })).toEqual({ status: "request_sent" })
    expect(JSON.parse(mockFetch.mock.calls[0]![1].body)).toEqual({ text: "hi", to: "@alice" })
  })

  it("create — rejects an unknown status", async () => {
    mockResponse({ status: "weird" })
    await expect(client.create({ text: "hi" })).rejects.toThrow("Unexpected response format")
  })

  it("keeps the sender on memos from other people", async () => {
    mockResponse({ ...memo("22222222-2222-2222-2222-222222222222", "x", "deploy"), from: "@bob" })
    expect((await client.get("22222222-2222-2222-2222-222222222222")).from).toBe("@bob")
  })

  it("surfaces server errors such as plan restrictions", async () => {
    mockResponse({ error: { code: "PLAN_REQUIRED", message: "Groups require a paid plan" } }, 403)
    await expect(client.create({ text: "hi", group: "work" })).rejects.toThrow("Groups require a paid plan")
  })

  it("rejects memos without expires_at (old server)", async () => {
    const { expires_at: _omit, ...old } = memo("33333333-3333-3333-3333-333333333333", "x")
    mockResponse(old)
    await expect(client.get("33333333-3333-3333-3333-333333333333")).rejects.toThrow("Unexpected response format")
  })
})

describe("helpers", () => {
  it("timeLeft", () => {
    const now = Date.parse("2026-12-09T00:00:00Z")
    expect(timeLeft("2026-12-09T00:45:00Z", now)).toBe("45m left")
    expect(timeLeft("2026-12-16T00:00:00Z", now)).toBe("7d left")
    expect(timeLeft("2026-12-08T23:00:00Z", now)).toBe("expiring")
  })

  it("formatBytes", () => {
    expect(formatBytes(1048576)).toBe("1.00 MB")
  })
})
