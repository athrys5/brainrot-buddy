type QueryParams = { [key: string]: string | number | undefined }

export async function apiGet<T>(path: string, params?: QueryParams): Promise<T> {
  const qs = params
    ? '?' +
      Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : ''
  const res = await fetch(`/api${path}${qs}`)
  if (!res.ok) throw new Error(`GET /api${path} failed: ${res.status}`)
  return res.json() as Promise<T>
}

export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`/api${path}`, { method: 'POST', body: form })
  if (!res.ok) {
    let detail = ''
    try {
      const body = await res.json()
      detail = body.error ?? JSON.stringify(body)
    } catch {
      detail = await res.text()
    }
    throw new Error(`POST /api${path} failed: ${res.status} ${detail}`)
  }
  return res.json() as Promise<T>
}

export interface PingResponse {
  message: string
  time: string
}

export interface DateRange {
  from: string
  to: string
}

export interface ImportResult {
  imported: number
  skipped: number
  dateRange: DateRange | null
}

export interface Summary {
  total: number
  days: number
  avgPerDay: number
  estimatedSeconds: number
  brainrotScore: number
}

export interface PerDayPoint {
  date: string
  count: number
}

export interface HeatmapCell {
  dow: number
  hour: number
  count: number
}

export interface TopAuthor {
  author: string
  count: number
}

export type StatsQuery = {
  from?: string
  to?: string
}

export const stats = {
  summary: (q: StatsQuery = {}) => apiGet<Summary>('/stats/summary', q),
  perDay: (q: StatsQuery = {}) => apiGet<PerDayPoint[]>('/stats/per-day', q),
  heatmap: (q: StatsQuery = {}) => apiGet<HeatmapCell[]>('/stats/heatmap', q),
  topAuthors: (q: StatsQuery & { limit?: number } = {}) =>
    apiGet<TopAuthor[]>('/stats/top-authors', q),
}
