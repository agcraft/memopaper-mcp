export interface Memo {
  id: string
  text: string
  group: string
  visibility: "private" | "public"
  created_at: string
  updated_at: string | null
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function assertMemo(value: unknown): Memo {
  if (
    typeof value !== "object" || value === null ||
    typeof (value as Record<string, unknown>).id !== "string" ||
    !UUID_REGEX.test((value as Record<string, unknown>).id as string) ||
    typeof (value as Record<string, unknown>).text !== "string" ||
    typeof (value as Record<string, unknown>).group !== "string"
  ) {
    throw new Error("Unexpected response format from API")
  }
  return value as Memo
}

export class MemoApiClient {
  constructor(
    private baseUrl: string,
    private apiKey: string
  ) {
    let parsed: URL
    try {
      parsed = new URL(baseUrl)
    } catch {
      throw new Error(`Invalid MEMOPAPER_API_URL: "${baseUrl}"`)
    }
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
      process.stderr.write("WARNING: MEMOPAPER_API_URL is not HTTPS. API key will be sent in plaintext.\n")
    }
  }

  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        ...options?.headers,
      },
    })

    if (res.status === 204) return {} as T

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      const raw: string = (err as { error?: { message?: string } })?.error?.message ?? `API error: ${res.status}`
      throw new Error(raw.length > 200 ? raw.slice(0, 200) + "…" : raw)
    }
    const body = await res.json()
    return body as T
  }

  async create(data: { text: string; group?: string; visibility?: string }): Promise<Memo> {
    const res = await this.request<unknown>("/memos", {
      method: "POST",
      body: JSON.stringify(data),
    })
    return assertMemo(res)
  }

  async list(params: { group?: string; visibility?: string; limit?: number; offset?: number; order?: "asc" | "desc" } = {}): Promise<{ data: Memo[]; total: number }> {
    const qs = new URLSearchParams()
    if (params.group) qs.set("group", params.group)
    if (params.visibility) qs.set("visibility", params.visibility)
    if (params.limit !== undefined) qs.set("limit", String(params.limit))
    if (params.offset !== undefined) qs.set("offset", String(params.offset))
    if (params.order) qs.set("order", params.order)
    return this.request(`/memos?${qs}`)
  }

  async first(group?: string): Promise<Memo | null> {
    const result = await this.list({ group, limit: 1, order: "asc" })
    return result.data[0] ?? null
  }

  async get(uuid: string): Promise<Memo> {
    const res = await this.request<unknown>(`/memos/${encodeURIComponent(uuid)}`)
    return assertMemo(res)
  }

  async pop(group?: string): Promise<Memo> {
    const qs = group ? `?group=${encodeURIComponent(group)}` : ""
    const res = await this.request<unknown>(`/memos/pop${qs}`, { method: "DELETE" })
    return assertMemo(res)
  }

  async delete(uuid: string): Promise<void> {
    await this.request(`/memos/${encodeURIComponent(uuid)}`, { method: "DELETE" })
  }

  async edit(uuid: string, text: string): Promise<Memo> {
    const res = await this.request<unknown>(`/memos/${encodeURIComponent(uuid)}`, {
      method: "PUT",
      body: JSON.stringify({ text }),
    })
    return assertMemo(res)
  }

  async stats(): Promise<{ total: number; groups: { group: string; count: number }[] }> {
    return this.request("/memos/stats")
  }
}
