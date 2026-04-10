import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  stats,
  type HeatmapCell,
  type PerDayPoint,
  type StatsQuery,
  type Summary,
  type TopAuthor,
} from '../lib/api'

type Loaded = {
  summary: Summary
  perDay: PerDayPoint[]
  heatmap: HeatmapCell[]
  topAuthors: TopAuthor[]
}

export function DashboardPage() {
  const [from, setFrom] = useState<string>('')
  const [to, setTo] = useState<string>('')
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const query: StatsQuery = useMemo(
    () => ({ from: from || undefined, to: to || undefined }),
    [from, to],
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      stats.summary(query),
      stats.perDay(query),
      stats.heatmap(query),
      stats.topAuthors({ ...query, limit: 10 }),
    ])
      .then(([summary, perDay, heatmap, topAuthors]) => {
        if (cancelled) return
        setData({ summary, perDay, heatmap, topAuthors })
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [query])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-3xl font-semibold text-white">Dashboard</h1>
        <div className="flex items-center gap-2 text-sm">
          <label className="text-gray-400">From</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-gray-200"
          />
          <label className="text-gray-400">To</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-gray-200"
          />
          {(from || to) && (
            <button
              onClick={() => {
                setFrom('')
                setTo('')
              }}
              className="text-gray-400 hover:text-white px-2 py-1"
            >
              clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-950 border border-red-800 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && !data && <div className="text-gray-500">Loading…</div>}

      {data && (
        <>
          <KpiGrid summary={data.summary} />
          <Card title="Reels per day">
            <PerDayChart data={data.perDay} />
          </Card>
          <Card title="Activity by day & hour (local time)">
            <Heatmap cells={data.heatmap} />
          </Card>
          <Card title="Top creators">
            <TopAuthorsChart data={data.topAuthors} />
          </Card>
        </>
      )}
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-gray-900 border border-gray-800 p-4">
      <h2 className="text-sm font-medium text-gray-400 mb-3">{title}</h2>
      {children}
    </div>
  )
}

function KpiGrid({ summary }: { summary: Summary }) {
  const hours = (summary.estimatedSeconds / 3600).toFixed(1)
  const days = (summary.estimatedSeconds / 86400).toFixed(1)
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <Kpi label="Total reels" value={summary.total.toLocaleString()} />
      <Kpi label="Active days" value={summary.days.toString()} />
      <Kpi label="Avg / day" value={summary.avgPerDay.toFixed(1)} />
      <Kpi label="Time spent" value={`${hours}h`} sub={`${days} days`} />
      <BrainrotScoreCard summary={summary} />
    </div>
  )
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-gray-900 border border-gray-800 p-4">
      <div className="text-xs uppercase tracking-wider text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-white">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  )
}

function BrainrotScoreCard({ summary }: { summary: Summary }) {
  const [open, setOpen] = useState(false)
  const { brainrotScore: score, breakdown } = summary
  const label = scoreLabel(score)

  return (
    <div
      className="relative rounded-lg bg-gray-900 border border-gray-800 p-4 cursor-help"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={() => setOpen((v) => !v)}
    >
      <div className="text-xs uppercase tracking-wider text-gray-500">Brainrot Score</div>
      <div className="mt-1 text-2xl font-semibold text-white">
        {score}
        <span className="text-sm text-gray-500">/100</span>
      </div>
      <div className="text-xs text-purple-400 mt-1">{label}</div>

      {open && (
        <div className="absolute z-10 right-0 top-full mt-2 w-72 rounded-md bg-gray-950 border border-gray-700 p-3 shadow-xl text-left">
          <div className="text-xs text-gray-400 mb-2">
            0–100 composite across three signals:
          </div>
          <BreakdownRow
            label="Daily volume"
            score={breakdown.volume}
            max={40}
            sub={`${summary.avgPerDay.toFixed(1)} reels/day`}
          />
          <BreakdownRow
            label="Late night (23:00–03:00)"
            score={breakdown.lateNight}
            max={30}
            sub={`${(breakdown.lateNightShare * 100).toFixed(1)}% of views`}
          />
          <BreakdownRow
            label="Longest binge"
            score={breakdown.binge}
            max={30}
            sub={`${breakdown.longestBingeReels} consecutive reels`}
          />
        </div>
      )}
    </div>
  )
}

function BreakdownRow({
  label,
  score,
  max,
  sub,
}: {
  label: string
  score: number
  max: number
  sub: string
}) {
  const pct = Math.round((score / max) * 100)
  return (
    <div className="mb-2 last:mb-0">
      <div className="flex justify-between text-xs text-gray-300">
        <span>{label}</span>
        <span className="text-gray-500">
          {score}/{max}
        </span>
      </div>
      <div className="h-1 bg-gray-800 rounded-full overflow-hidden mt-1">
        <div className="h-full bg-purple-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="text-[10px] text-gray-500 mt-0.5">{sub}</div>
    </div>
  )
}

function scoreLabel(score: number): string {
  if (score >= 80) return 'terminally cooked'
  if (score >= 60) return 'heavy rotation'
  if (score >= 40) return 'moderate brainrot'
  if (score >= 20) return 'casual scroller'
  return 'barely online'
}

function PerDayChart({ data }: { data: PerDayPoint[] }) {
  if (data.length === 0) return <Empty />
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
        <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
        <XAxis dataKey="date" stroke="#6b7280" fontSize={11} minTickGap={24} />
        <YAxis stroke="#6b7280" fontSize={11} />
        <Tooltip
          contentStyle={{ background: '#0b0b12', border: '1px solid #374151', fontSize: 12 }}
          labelStyle={{ color: '#d1d5db' }}
        />
        <Line
          type="monotone"
          dataKey="count"
          stroke="#a855f7"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

function TopAuthorsChart({ data }: { data: TopAuthor[] }) {
  if (data.length === 0) return <Empty />
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 28)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 80 }}>
        <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" stroke="#6b7280" fontSize={11} />
        <YAxis type="category" dataKey="author" stroke="#6b7280" fontSize={11} width={80} />
        <Tooltip
          contentStyle={{ background: '#0b0b12', border: '1px solid #374151', fontSize: 12 }}
          labelStyle={{ color: '#d1d5db' }}
          cursor={{ fill: 'rgba(168,85,247,0.1)' }}
        />
        <Bar dataKey="count" fill="#a855f7" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function Heatmap({ cells }: { cells: HeatmapCell[] }) {
  if (cells.length === 0) return <Empty />

  const matrix: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0))
  let max = 0
  for (const c of cells) {
    matrix[c.dow][c.hour] = c.count
    if (c.count > max) max = c.count
  }

  return (
    <div className="overflow-x-auto">
      <div className="inline-block">
        <div className="flex">
          <div className="w-10" />
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="w-5 text-[9px] text-gray-500 text-center">
              {h % 3 === 0 ? h : ''}
            </div>
          ))}
        </div>
        {matrix.map((row, dow) => (
          <div key={dow} className="flex items-center">
            <div className="w-10 text-xs text-gray-500 pr-2 text-right">{DOW_LABELS[dow]}</div>
            {row.map((count, h) => {
              const intensity = max === 0 ? 0 : count / max
              return (
                <div
                  key={h}
                  title={`${DOW_LABELS[dow]} ${h}:00 — ${count}`}
                  className="w-5 h-5 m-px rounded-sm"
                  style={{
                    background:
                      count === 0
                        ? '#111827'
                        : `rgba(168, 85, 247, ${0.15 + intensity * 0.85})`,
                  }}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function Empty() {
  return <div className="text-gray-500 text-sm py-8 text-center">No data in this range</div>
}
