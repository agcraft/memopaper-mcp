export interface Memo {
  id: string
  text: string
  group: string
  visibility: "private" | "public"
  created_at: string
  updated_at: string | null
}

export class MemoApiClient {
  constructor(
    private baseUrl: string,
    private apiKey: string
  ) {}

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
      throw new Error((err as { error?: { message?: string } })?.error?.message ?? `API error: ${res.status}`)
    }
    const body = await res.json()
    return body as T
  }

  async create(data: { text: string; group?: string; visibility?: string }): Promise<Memo> {
    return this.request<Memo>("/memos", {
      method: "POST",
      body: JSON.stringify(data),
    })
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
    return this.request(`/memos/${encodeURIComponent(uuid)}`)
  }

  async pop(group?: string): Promise<Memo> {
    const qs = group ? `?group=${encodeURIComponent(group)}` : ""
    return this.request(`/memos/pop${qs}`, { method: "DELETE" })
  }

  async delete(uuid: string): Promise<void> {
    await this.request(`/memos/${encodeURIComponent(uuid)}`, { method: "DELETE" })
  }

  async edit(uuid: string, text: string): Promise<Memo> {
    return this.request(`/memos/${encodeURIComponent(uuid)}`, {
      method: "PUT",
      body: JSON.stringify({ text }),
    })
  }

  async stats(): Promise<{ total: number; groups: { group: string; count: number }[] }> {
    return this.request("/memos/stats")
  }
}
