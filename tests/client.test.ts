import { describe, it, expect, vi, beforeEach } from "vitest"

const mockFetch = vi.fn()
vi.stubGlobal("fetch", mockFetch)

import { MemoApiClient } from "../src/client.js"

const client = new MemoApiClient("http://localhost:3000", "mp_testkey")

function mockResponse(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}

describe("MemoApiClient", () => {
  beforeEach(() => vi.clearAllMocks())

  it("create — POST /api/memos + Bearer 헤더", async () => {
    mockResponse({ id: "11111111-1111-1111-1111-111111111111", text: "hi", group: "inbox", visibility: "private", created_at: "2026-01-01" })
    const memo = await client.create({ text: "hi" })
    expect(memo.text).toBe("hi")
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/memos",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer mp_testkey" }),
      })
    )
  })

  it("list — GET /api/memos?group=inbox", async () => {
    mockResponse({ data: [], total: 0 })
    await client.list({ group: "inbox" })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("group=inbox"),
      expect.any(Object)
    )
  })

  it("list — offset 파라미터 전달 (getNth 기반)", async () => {
    mockResponse({ data: [{ id: "uuid2", text: "2nd", group: "inbox", visibility: "private", created_at: "2026-01-01" }], total: 5 })
    const result = await client.list({ limit: 1, offset: 1 })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("offset=1"),
      expect.any(Object)
    )
    expect(result.data[0].text).toBe("2nd")
  })

  it("pop — DELETE /api/memos/pop?group=deploy", async () => {
    mockResponse({ id: "22222222-2222-2222-2222-222222222222", text: "popped", group: "deploy", visibility: "private", created_at: "2026-01-01" })
    const memo = await client.pop("deploy")
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/memos/pop?group=deploy"),
      expect.objectContaining({ method: "DELETE" })
    )
    expect(memo.text).toBe("popped")
  })

  it("edit — PUT /api/memos/:uuid", async () => {
    const uuid = "33333333-3333-3333-3333-333333333333"
    mockResponse({ id: uuid, text: "updated", group: "inbox", visibility: "private", created_at: "2026-01-01" })
    const memo = await client.edit(uuid, "updated")
    expect(mockFetch).toHaveBeenCalledWith(
      `http://localhost:3000/api/memos/${uuid}`,
      expect.objectContaining({ method: "PUT" })
    )
    expect(memo.text).toBe("updated")
  })

  it("API 에러 시 Error throw", async () => {
    mockResponse({ error: { code: "UNAUTHORIZED", message: "인증 필요" } }, 401)
    await expect(client.create({ text: "hi" })).rejects.toThrow("인증 필요")
  })
})
