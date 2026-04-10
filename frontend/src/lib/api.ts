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

export async function apiSend<T>(method: 'PUT' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    let detail = ''
    try {
      const parsed = await res.json()
      detail = parsed.error ?? JSON.stringify(parsed)
    } catch {
      detail = await res.text()
    }
    throw new Error(`${method} /api${path} failed: ${res.status} ${detail}`)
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

export interface BrainrotBreakdown {
  volume: number
  lateNight: number
  binge: number
  lateNightShare: number
  longestBingeReels: number
}

export interface Summary {
  total: number
  days: number
  avgPerDay: number
  estimatedSeconds: number
  brainrotScore: number
  breakdown: BrainrotBreakdown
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

export interface AppSettings {
  secondsPerReel: number
  timezone: string
}

export interface SettingsUpdate {
  secondsPerReel?: number
  timezone?: string
}

export interface WipeResult {
  deleted: number
}

export const settingsApi = {
  get: () => apiGet<AppSettings>('/settings'),
  update: (body: SettingsUpdate) => apiSend<AppSettings>('PUT', '/settings', body),
  wipe: () => apiSend<WipeResult>('DELETE', '/data'),
}
