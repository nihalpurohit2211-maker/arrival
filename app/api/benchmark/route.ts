import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type SummaryRow = {
  variant: string
  policy: string
  completed: number
  unresolved: number
  reached: number
  failed: number
  percentFailed: number
  median: number | null
  p90: number | null
  changes: number
  falseConfirmations: number
  doubleAllocations: number
  reconfirmations: number
  p95RankMs: number
}

type PairRow = {
  id: string
  p2: number | null
  p3: number | null
  delta: number | null
}

type RawRow = {
  variant: string
  category: string
  policy: string
  handoff: number | null
  firstFailure: number | null
}

let cached: { mtimeMs: number; payload: unknown } | null = null

function loadBenchmark() {
  const file = join(process.cwd(), 'results', 'benchmark.json')
  const st = statSync(file)
  if (cached && cached.mtimeMs === st.mtimeMs) return cached.payload

  const raw = JSON.parse(readFileSync(file, 'utf8')) as {
    host?: unknown
    offline?: { events: number; attempts: number; pending: number; lost: number }
    results?: SummaryRow[]
    pairs?: PairRow[]
    rows?: RawRow[]
  }

  const pairs = raw.pairs ?? []
  const pairedCounts = {
    faster: pairs.filter((p) => p.delta != null && p.delta < 0).length,
    tied: pairs.filter((p) => p.delta === 0).length,
    slower: pairs.filter((p) => p.delta != null && p.delta > 0).length,
    p2Only: pairs.filter((p) => p.p2 != null && p.p3 == null).length,
    p3Only: pairs.filter((p) => p.p2 == null && p.p3 != null).length,
    neither: pairs.filter((p) => p.p2 == null && p.p3 == null).length,
  }

  const catMap = new Map<string, Record<string, { completed: number; failed: number; total: number }>>()
  for (const r of raw.rows ?? []) {
    if (r.variant !== 'standard') continue
    let entry = catMap.get(r.category)
    if (!entry) {
      entry = {}
      catMap.set(r.category, entry)
    }
    const cell = entry[r.policy] ?? { completed: 0, failed: 0, total: 0 }
    cell.total++
    if (r.handoff != null) cell.completed++
    if (r.firstFailure === 1) cell.failed++
    entry[r.policy] = cell
  }

  const categories = [...catMap.entries()].map(([category, policies]) => ({ category, policies }))

  const payload = {
    generatedAt: new Date(st.mtimeMs).toISOString(),
    host: raw.host ?? null,
    offline: raw.offline ?? null,
    results: raw.results ?? [],
    pairedCounts,
    sampleFaster: pairs.filter((p) => p.delta != null && p.delta < 0).slice(0, 8),
    sampleLosses: pairs.filter((p) => p.p2 != null && p.p3 == null).slice(0, 8),
    categories,
  }
  cached = { mtimeMs: st.mtimeMs, payload }
  return payload
}

export async function GET() {
  try {
    return Response.json(loadBenchmark(), {
      status: 200,
      headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    })
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return Response.json(
        { error: 'BENCHMARK_NOT_FOUND', message: 'Run npm run benchmark to generate results/benchmark.json.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } },
      )
    }
    return Response.json(
      { error: 'INTERNAL_ERROR', message: 'Failed to load benchmark results.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}
