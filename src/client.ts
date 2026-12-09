export interface Memo {
  id: string
  text: string
  /** "inbox" or the name of a shared group */
  group: string
  /** null = you; otherwise who sent it ("@alias", an email, or "member") */
  from: string | null
  size_bytes: number
  created_at: string
  expires_at: string
}

export type SendResult =
  | { status: "delivered"; id: string; delivered: number; size_bytes: number; expires_at: string }
  | { status: "request_sent" }
  | { status: "no_recipients" }

export interface Usage {
  total: number
  plan: string
  alias: string | null
  can_send_others: boolean
  received: number
  max_inbound: number
  memos: number
  max_memos: number
  bytes: number
  max_total_bytes: number
  max_memo_bytes: number
  ttl_seconds: number
  groups: { group: string; count: number }[]
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function assertMemo(value: unknown): Memo {
  const v = value as Record<string, unknown> | null
  if (
    typeof v !== "object" || v === null ||
    typeof v.id !== "string" || !UUID_REGEX.test(v.id) ||
    typeof v.text !== "string" ||
    typeof v.group !== "string" ||
    (v.from !== null && typeof v.from !== "string") ||
    typeof v.expires_at !== "string"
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

  /** No target = to yourself. `to` = "@alias" or email, `group` = a shared group. */
  async create(data: { text: string; to?: string; group?: string }): Promise<SendResult> {
    const res = await this.request<SendResult>("/memos", {
      method: "POST",
      body: JSON.stringify(data),
    })
    if (!res || !["delivered", "request_sent", "no_recipients"].includes(res.status)) {
      throw new Error("Unexpected response format from API")
    }
    return res
  }

  async list(params: { group?: string; limit?: number; offset?: number; order?: "asc" | "desc" } = {}): Promise<{ data: Memo[]; total: number }> {
    const qs = new URLSearchParams()
    if (params.group) qs.set("group", params.group)
    if (params.limit !== undefined) qs.set("limit", String(params.limit))
    if (params.offset !== undefined) qs.set("offset", String(params.offset))
    if (params.order) qs.set("order", params.order)
    return this.request(`/memos?${qs}`)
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

  async stats(): Promise<Usage> {
    return this.request("/memos/stats")
  }
}

/** "59m left", "2h left", "6d left", "expiring" */
export function timeLeft(expiresAt: string, now = Date.now()): string {
  const mins = Math.floor((new Date(expiresAt).getTime() - now) / 60000)
  if (mins < 1) return "expiring"
  if (mins < 60) return `${mins}m left`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h left`
  return `${Math.floor(hours / 24)}d left`
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}
