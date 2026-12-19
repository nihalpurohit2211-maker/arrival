'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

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

type CategoryRow = {
  category: string
  policies: Record<string, { completed: number; failed: number; total: number }>
}

type BenchmarkPayload = {
  generatedAt?: string
  host: string | null
  offline: { events: number; attempts: number; pending: number; lost: number } | null
  results: SummaryRow[]
  pairedCounts: {
    faster: number
    tied: number
    slower: number
    p2Only: number
    p3Only: number
    neither: number
  }
  sampleFaster: PairRow[]
  sampleLosses: PairRow[]
  categories: CategoryRow[]
}

const VARIANTS = [
  { id: 'standard', label: 'standard', caption: 'Baseline reliability & horizon' },
  { id: 'unreliable', label: 'unreliable', caption: 'High unrelated admission loss (34%)' },
  { id: 'short', label: 'short', caption: 'Coverage horizon −4 min' },
  { id: 'long', label: 'long', caption: 'Coverage horizon +6 min' },
] as const

const POLICY_META: Record<string, { title: string; sub: string }> = {
  P0: { title: 'P0', sub: 'Nearest route' },
  P1: { title: 'P1', sub: 'Nearest capable' },
  P2: { title: 'P2', sub: 'Present readiness' },
  P3: { title: 'P3', sub: 'Arrival Window' },
}

const POLICY_COLORS: Record<string, string> = {
  P0: '#6b7f94',
  P1: '#4f6f7a',
  P2: '#b7791f',
  P3: '#123b3a',
}

const POLICY_ACCENT: Record<string, string> = {
  P0: '#6b7f94',
  P1: '#52707a',
  P2: '#b7791f',
  P3: '#237b57',
}

const POLICIES = ['P0', 'P1', 'P2', 'P3'] as const

const SCOPED_CSS = `
.ia-bench {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.ia-bench > .ia-card {
  padding: 12px 14px;
  gap: 8px;
}
.ia-bench-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.ia-bench-head h2 {
  font-size: 15.5px;
  line-height: 1.25;
}
.ia-bench-head .ia-muted {
  font-size: 12px;
  line-height: 1.3;
}
.ia-bench-disclaimer {
  background: var(--tight-bg);
  border: 1px solid var(--tight-border);
  color: #6b450b;
  padding: 5px 11px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
}
.ia-bench-verdict {
  background: linear-gradient(135deg, #0f3332 0%, #164642 100%);
  color: #f4f8f6;
  border: 1px solid #0d2b2a;
  border-radius: 10px;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ia-bench-verdict-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.ia-bench-verdict-kicker {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #9ed3bc;
}
.ia-bench-verdict-sub {
  font-size: 11.5px;
  color: #cce1d8;
}
.ia-bench-verdict-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.ia-bench-verdict-kpi {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.ia-bench-verdict-kpi small {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #b7dfd0;
}
.ia-bench-verdict-kpi strong {
  font-size: 19px;
  line-height: 1.15;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}
.ia-bench-verdict-kpi span {
  font-size: 11px;
  line-height: 1.28;
  color: #dcebe5;
}
.ia-bench-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.ia-bench-pill {
  padding: 3px 10px;
  min-height: 28px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
}
.ia-bench-pill.is-active {
  background: var(--forest);
  border-color: var(--forest);
  color: #ffffff;
}
.ia-bench-charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 2px;
}
.ia-bench-chart-card {
  background: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 9px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.ia-bench-chart-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ia-bench-chart-head h3 {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--forest);
  letter-spacing: -0.01em;
}
.ia-bench-chart-head span {
  font-size: 11px;
  color: var(--muted);
  font-weight: 500;
}
.ia-bench-bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ia-bench-bar-row {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) 74px;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.ia-bench-bar-label {
  font-weight: 700;
  color: var(--graphite);
}
.ia-bench-bar-label.is-p3 {
  color: var(--forest);
}
.ia-bench-bar-track {
  position: relative;
  height: 12px;
  border-radius: 999px;
  background: #e7ece9;
  overflow: hidden;
}
.ia-bench-bar-track.is-range {
  overflow: visible;
  background: linear-gradient(
    90deg,
    #e7ece9 0%,
    #e7ece9 100%
  );
}
.ia-bench-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ia-bench-bar-val {
  text-align: right;
  font-weight: 650;
  color: var(--graphite);
  white-space: nowrap;
}
.ia-bench-bar-val.is-p3 {
  color: var(--forest);
}
.ia-bench-bar-val.is-bad {
  color: var(--critical);
}
.ia-bench-bar-val.is-ok {
  color: var(--approved);
}
.ia-bench-range-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(18, 59, 58, 0.14);
  pointer-events: none;
}
.ia-bench-axis {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) 74px;
  gap: 8px;
  font-size: 10px;
  color: var(--muted);
  margin-top: -2px;
}
.ia-bench-axis-ticks {
  display: flex;
  justify-content: space-between;
  font-variant-numeric: tabular-nums;
}
.ia-bench-callout {
  background: #f3f7f5;
  border: 1px solid #c9dcd3;
  border-left: 3.5px solid var(--forest);
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ia-bench-callout h3 {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--forest);
}
.ia-bench-callout ul {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.42;
  color: var(--graphite);
}
.ia-bench-callout code {
  font-size: 11px;
  background: rgba(18, 59, 58, 0.08);
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--forest);
}
.ia-bench-scroll {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}
.ia-bench-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  min-width: 680px;
}
.ia-bench-table th,
.ia-bench-table td {
  text-align: left;
  padding: 5px 8px;
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}
.ia-bench-table th {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
  background: var(--surface-subtle);
}
.ia-bench-table tbody tr.is-p3 {
  background: var(--forest-soft);
}
.ia-bench-table tbody tr.is-p3 td:first-child {
  box-shadow: inset 3px 0 0 var(--approved);
}
.ia-bench-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ia-bench-policy-sub {
  display: block;
  font-size: 11px;
  color: var(--muted);
  font-weight: 500;
}
.ia-bench-strip {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}
.ia-bench-stat {
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 9px 10px;
  background: var(--surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.ia-bench-stat strong {
  font-size: 20px;
  line-height: 1.15;
  color: var(--forest);
  font-variant-numeric: tabular-nums;
}
.ia-bench-stat small {
  font-size: 11px;
  color: var(--muted);
  line-height: 1.25;
}
.ia-bench-stat.is-good strong {
  color: var(--approved);
}
.ia-bench-stat.is-warn strong {
  color: var(--tight);
}
.ia-bench-stat.is-bad strong {
  color: var(--critical);
}
.ia-bench-two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.ia-bench-cases {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
}
.ia-bench-cases li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}
.ia-bench-offline {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.ia-bench-grid-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(240px, 1fr);
  gap: 10px;
  align-items: start;
}
.ia-bench-cat-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  min-width: 440px;
}
.ia-bench-cat-table th,
.ia-bench-cat-table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}
.ia-bench-cat-table th {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
  background: var(--surface-subtle);
}
@media (max-width: 980px) {
  .ia-bench-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .ia-bench-grid-bottom {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 780px) {
  .ia-bench-charts {
    grid-template-columns: 1fr;
  }
  .ia-bench-verdict-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .ia-bench-two {
    grid-template-columns: 1fr;
  }
  .ia-bench-offline {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ia-bench-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`

function formatGenTime(iso?: string): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}

export function BenchmarkPanel() {
  const [data, setData] = useState<BenchmarkPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [variant, setVariant] = useState<(typeof VARIANTS)[number]['id']>('standard')

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/benchmark', { cache: 'no-store', signal })
      const body = (await res.json().catch(() => null)) as
        | BenchmarkPayload
        | { message?: string; error?: string }
        | null
      if (!res.ok) {
        const msg =
          (body && 'message' in body && body.message) ||
          'Run npm run benchmark to generate results/benchmark.json.'
        setData(null)
        setError(msg)
        return
      }
      setData(body as BenchmarkPayload)
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return
      setData(null)
      setError('Run npm run benchmark to generate results/benchmark.json.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const ac = new AbortController()
    void load(ac.signal)
    return () => ac.abort()
  }, [load])

  const activeVariantMeta = VARIANTS.find((item) => item.id === variant) ?? VARIANTS[0]

  const rowsForVariant = useMemo(() => {
    if (!data) return []
    const order = new Map<string, number>(POLICIES.map((p, i) => [p, i]))
    return data.results
      .filter((r) => r.variant === variant)
      .sort((a, b) => (order.get(a.policy) ?? 99) - (order.get(b.policy) ?? 99))
  }, [data, variant])

  const genLabel = formatGenTime(data?.generatedAt)

  const chartScales = useMemo(() => {
    const maxChanges = Math.max(10, ...rowsForVariant.map((r) => r.changes))
    const maxFalseGreen = Math.max(4, ...rowsForVariant.map((r) => r.falseConfirmations))
    const maxMinutes = Math.max(
      24,
      ...rowsForVariant.map((r) => Math.max(r.median ?? 0, r.p90 ?? 0)),
    )
    const minMinutes = 0
    return {
      maxChanges: Math.ceil(maxChanges / 10) * 10,
      maxFalseGreen: Math.ceil(maxFalseGreen / 2) * 2,
      minMinutes,
      maxMinutes: Math.ceil(maxMinutes / 5) * 5,
    }
  }, [rowsForVariant])

  const p2Standard = useMemo(
    () => data?.results.find((r) => r.variant === 'standard' && r.policy === 'P2') ?? null,
    [data],
  )
  const p3Standard = useMemo(
    () => data?.results.find((r) => r.variant === 'standard' && r.policy === 'P3') ?? null,
    [data],
  )

  const verdict = useMemo(() => {
    const p0 = rowsForVariant.find((r) => r.policy === 'P0') ?? null
    const p3 = rowsForVariant.find((r) => r.policy === 'P3') ?? null
    if (!p0 || !p3) return null
    const rateDelta = Number((p0.percentFailed - p3.percentFailed).toFixed(2))
    const churnCutPct = p0.changes > 0 ? Math.round(((p0.changes - p3.changes) / p0.changes) * 100) : 0
    return {
      p0,
      p3,
      rateDelta,
      churnCutPct,
      refusalsAvoided: p0.failed - p3.failed,
      abstentions: p3.unresolved,
    }
  }, [rowsForVariant])

  return (
    <div className="ia-bench">
      <style>{SCOPED_CSS}</style>

      <div className="ia-bench-disclaimer" role="note">
        Synthetic simulation inputs only — does not measure clinical efficacy.
      </div>

      {!loading && data && verdict && (
        <section className="ia-bench-verdict" aria-label="Executive benchmark verdict">
          <div className="ia-bench-verdict-top">
            <span className="ia-bench-verdict-kicker">
              Executive Verdict · {activeVariantMeta.id} variant
            </span>
            <span className="ia-bench-verdict-sub">
              Arrival Window (P3) vs nearest-route baseline (P0) across 100 paired scenarios
            </span>
          </div>
          <div className="ia-bench-verdict-grid">
            <div className="ia-bench-verdict-kpi">
              <small>First-stop refusals avoided</small>
              <strong>
                {verdict.rateDelta > 0
                  ? `−${verdict.rateDelta} pp`
                  : verdict.rateDelta < 0
                    ? `+${Math.abs(verdict.rateDelta)} pp`
                    : '0 pp'}
              </strong>
              <span>
                P3 {verdict.p3.percentFailed}% ({verdict.p3.failed}/{verdict.p3.reached}) vs P0{' '}
                {verdict.p0.percentFailed}% ({verdict.p0.failed}/{verdict.p0.reached}) ·{' '}
                {verdict.refusalsAvoided >= 0
                  ? `${verdict.refusalsAvoided} fewer refusals`
                  : `${Math.abs(verdict.refusalsAvoided)} more`}
              </span>
            </div>
            <div className="ia-bench-verdict-kpi">
              <small>Decision churn cut</small>
              <strong>{verdict.churnCutPct}%</strong>
              <span>
                {verdict.p3.changes} changes under P3 vs {verdict.p0.changes} under P0
              </span>
            </div>
            <div className="ia-bench-verdict-kpi">
              <small>Safe abstentions</small>
              <strong>{verdict.abstentions}</strong>
              <span>
                P3 withholds blind green commitments on <strong>{verdict.abstentions}</strong>{' '}
                unverified/out-of-horizon cases instead of routing to unready doors like P0/P1
              </span>
            </div>
          </div>
        </section>
      )}

      {loading && (
        <section className="ia-card">
          <p className="ia-muted">Loading benchmark results from /api/benchmark…</p>
        </section>
      )}

      {!loading && error && (
        <section className="ia-card" role="alert">
          <h2>Benchmark evidence unavailable</h2>
          <p className="ia-muted">{error}</p>
          <div className="ia-row-actions">
            <button type="button" className="ia-btn-sm" onClick={() => void load()}>
              Retry
            </button>
          </div>
        </section>
      )}

      {!loading && data && (
        <>
          <section className="ia-card">
            <div className="ia-bench-head">
              <div>
                <h2>Policy comparison (P0–P3)</h2>
                <p className="ia-muted">
                  Paired counterfactual suite across 100 synthetic scenarios (10 categories × 10 reps).
                  {genLabel ? ` Generated ${genLabel}.` : ''}
                  {data.host ? ` Host: ${data.host}.` : ''}
                </p>
              </div>
              <div className="ia-bench-pills" role="tablist" aria-label="Sensitivity variant">
                {VARIANTS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={variant === v.id}
                    className={'ia-bench-pill' + (variant === v.id ? ' is-active' : '')}
                    onClick={() => setVariant(v.id)}
                    title={v.caption}
                  >
                    {v.id}
                  </button>
                ))}
              </div>
            </div>
            <p className="ia-muted" style={{ fontSize: 11.5, marginTop: -2 }}>
              Variant: <strong>{activeVariantMeta.id}</strong> — {activeVariantMeta.caption}.
            </p>

            {rowsForVariant.length > 0 && (
              <div className="ia-bench-charts" aria-label={`Visual comparison for ${activeVariantMeta.id} variant`}>
                {/* 1. Completion rate (out of 100) */}
                <div className="ia-bench-chart-card">
                  <div className="ia-bench-chart-head">
                    <h3>Completion rate</h3>
                    <span>Completed out of 100 scenarios</span>
                  </div>
                  <div className="ia-bench-bars">
                    {rowsForVariant.map((row) => {
                      const pct = Math.max(0, Math.min(100, row.completed))
                      const fill = row.policy === 'P3' ? POLICY_ACCENT.P3 : POLICY_COLORS[row.policy] ?? '#6b7f94'
                      return (
                        <div key={row.policy} className="ia-bench-bar-row">
                          <span className={'ia-bench-bar-label' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.policy}
                          </span>
                          <div className="ia-bench-bar-track" aria-hidden="true">
                            <span className="ia-bench-range-tick" style={{ left: '50%' }} />
                            <div
                              className="ia-bench-bar-fill"
                              style={{ width: `${pct}%`, background: fill }}
                            />
                          </div>
                          <span className={'ia-bench-bar-val' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.completed} / 100
                          </span>
                        </div>
                      )
                    })}
                    <div className="ia-bench-axis" aria-hidden="true">
                      <span />
                      <div className="ia-bench-axis-ticks">
                        <span>0</span>
                        <span>50</span>
                        <span>100</span>
                      </div>
                      <span />
                    </div>
                  </div>
                </div>

                {/* 2. Decision changes (churn) */}
                <div className="ia-bench-chart-card">
                  <div className="ia-bench-chart-head">
                    <h3>Decision changes (churn)</h3>
                    <span>Proposals after first (lower is calmer)</span>
                  </div>
                  <div className="ia-bench-bars">
                    {rowsForVariant.map((row) => {
                      const pct = Math.max(0, Math.min(100, (row.changes / chartScales.maxChanges) * 100))
                      const fill =
                        row.changes >= 80
                          ? '#cf483d'
                          : row.policy === 'P3'
                            ? '#123b3a'
                            : POLICY_COLORS[row.policy] ?? '#6b7f94'
                      return (
                        <div key={row.policy} className="ia-bench-bar-row">
                          <span className={'ia-bench-bar-label' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.policy}
                          </span>
                          <div className="ia-bench-bar-track" aria-hidden="true">
                            <span className="ia-bench-range-tick" style={{ left: '50%' }} />
                            <div
                              className="ia-bench-bar-fill"
                              style={{ width: `${pct}%`, background: fill }}
                            />
                          </div>
                          <span className={'ia-bench-bar-val' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.changes}
                          </span>
                        </div>
                      )
                    })}
                    <div className="ia-bench-axis" aria-hidden="true">
                      <span />
                      <div className="ia-bench-axis-ticks">
                        <span>0</span>
                        <span>{Math.round(chartScales.maxChanges / 2)}</span>
                        <span>{chartScales.maxChanges}</span>
                      </div>
                      <span />
                    </div>
                  </div>
                </div>

                {/* 3. Median vs p90 closure time (min) */}
                <div className="ia-bench-chart-card">
                  <div className="ia-bench-chart-head">
                    <h3>Median vs p90 closure time</h3>
                    <span>Minutes among completed handoffs</span>
                  </div>
                  <div className="ia-bench-bars">
                    {rowsForVariant.map((row) => {
                      const hasVals = row.median != null && row.p90 != null
                      const medPct = hasVals
                        ? Math.max(0, Math.min(100, (row.median! / chartScales.maxMinutes) * 100))
                        : 0
                      const p90Pct = hasVals
                        ? Math.max(medPct, Math.min(100, (row.p90! / chartScales.maxMinutes) * 100))
                        : 0
                      const color = row.policy === 'P3' ? '#237b57' : POLICY_COLORS[row.policy] ?? '#6b7f94'
                      return (
                        <div key={row.policy} className="ia-bench-bar-row">
                          <span className={'ia-bench-bar-label' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.policy}
                          </span>
                          <div className="ia-bench-bar-track is-range" aria-hidden="true">
                            <span className="ia-bench-range-tick" style={{ left: '50%' }} />
                            {hasVals && (
                              <>
                                <span
                                  style={{
                                    position: 'absolute',
                                    left: 0,
                                    top: '50%',
                                    width: `${medPct}%`,
                                    height: 4,
                                    transform: 'translateY(-50%)',
                                    borderRadius: 999,
                                    background: color,
                                    opacity: 0.24,
                                  }}
                                />
                                <span
                                  style={{
                                    position: 'absolute',
                                    left: `${medPct}%`,
                                    top: '50%',
                                    width: `${Math.max(1.5, p90Pct - medPct)}%`,
                                    height: 6,
                                    transform: 'translateY(-50%)',
                                    borderRadius: 999,
                                    background: color,
                                  }}
                                />
                                <span
                                  style={{
                                    position: 'absolute',
                                    left: `${medPct}%`,
                                    top: '50%',
                                    width: 10,
                                    height: 10,
                                    transform: 'translate(-50%, -50%)',
                                    borderRadius: '50%',
                                    background: '#123b3a',
                                    border: '1.5px solid #ffffff',
                                    boxShadow: '0 1px 2px rgba(18,59,58,0.28)',
                                  }}
                                />
                                <span
                                  style={{
                                    position: 'absolute',
                                    left: `${p90Pct}%`,
                                    top: '50%',
                                    width: 8,
                                    height: 8,
                                    transform: 'translate(-50%, -50%)',
                                    borderRadius: '50%',
                                    background: color,
                                    border: '1.5px solid #ffffff',
                                    boxShadow: '0 1px 2px rgba(18,59,58,0.22)',
                                  }}
                                />
                              </>
                            )}
                          </div>
                          <span className={'ia-bench-bar-val' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {hasVals ? `${row.median} / ${row.p90}m` : '—'}
                          </span>
                        </div>
                      )
                    })}
                    <div className="ia-bench-axis" aria-hidden="true">
                      <span />
                      <div className="ia-bench-axis-ticks">
                        <span>0m</span>
                        <span>{Math.round(chartScales.maxMinutes / 2)}m</span>
                        <span>{chartScales.maxMinutes}m</span>
                      </div>
                      <span>med / p90</span>
                    </div>
                  </div>
                </div>

                {/* 4. False green count */}
                <div className="ia-bench-chart-card">
                  <div className="ia-bench-chart-head">
                    <h3>False green count</h3>
                    <span>Post-accept physical loss after commitment</span>
                  </div>
                  <div className="ia-bench-bars">
                    {rowsForVariant.map((row) => {
                      const pct = Math.max(
                        0,
                        Math.min(100, (row.falseConfirmations / chartScales.maxFalseGreen) * 100),
                      )
                      const fill =
                        row.falseConfirmations === 0
                          ? '#237b57'
                          : row.falseConfirmations >= 10
                            ? '#cf483d'
                            : row.policy === 'P3'
                              ? '#b7791f'
                              : POLICY_COLORS[row.policy] ?? '#6b7f94'
                      return (
                        <div key={row.policy} className="ia-bench-bar-row">
                          <span className={'ia-bench-bar-label' + (row.policy === 'P3' ? ' is-p3' : '')}>
                            {row.policy}
                          </span>
                          <div className="ia-bench-bar-track" aria-hidden="true">
                            <span className="ia-bench-range-tick" style={{ left: '50%' }} />
                            <div
                              className="ia-bench-bar-fill"
                              style={{ width: `${row.falseConfirmations > 0 ? Math.max(3, pct) : 0}%`, background: fill }}
                            />
                          </div>
                          <span
                            className={
                              'ia-bench-bar-val ' +
                              (row.falseConfirmations === 0
                                ? 'is-ok'
                                : row.falseConfirmations >= 10
                                  ? 'is-bad'
                                  : '')
                            }
                          >
                            {row.falseConfirmations}
                          </span>
                        </div>
                      )
                    })}
                    <div className="ia-bench-axis" aria-hidden="true">
                      <span />
                      <div className="ia-bench-axis-ticks">
                        <span>0</span>
                        <span>{Math.round(chartScales.maxFalseGreen / 2)}</span>
                        <span>{chartScales.maxFalseGreen}</span>
                      </div>
                      <span>count</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="ia-bench-scroll">
              <table className="ia-bench-table">
                <thead>
                  <tr>
                    <th>Policy</th>
                    <th className="ia-bench-num">Completed</th>
                    <th className="ia-bench-num">Unresolved</th>
                    <th className="ia-bench-num">First Refusal / Reached</th>
                    <th className="ia-bench-num">Median</th>
                    <th className="ia-bench-num">p90</th>
                    <th className="ia-bench-num">Changes</th>
                    <th className="ia-bench-num">False green</th>
                    <th className="ia-bench-num">Double claims</th>
                    <th className="ia-bench-num">p95 ms</th>
                  </tr>
                </thead>
                <tbody>
                  {rowsForVariant.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="ia-muted">
                        No rows for variant {variant}.
                      </td>
                    </tr>
                  ) : (
                    rowsForVariant.map((row) => {
                      const meta = POLICY_META[row.policy] ?? { title: row.policy, sub: '' }
                      return (
                        <tr key={row.policy} className={row.policy === 'P3' ? 'is-p3' : ''}>
                          <td>
                            <strong>{meta.title}</strong>
                            {meta.sub && <span className="ia-bench-policy-sub">{meta.sub}</span>}
                          </td>
                          <td className="ia-bench-num">{row.completed}</td>
                          <td className="ia-bench-num">{row.unresolved}</td>
                          <td className="ia-bench-num">
                            {row.failed} / {row.reached} ({row.percentFailed}%)
                          </td>
                          <td className="ia-bench-num">{row.median != null ? `${row.median}m` : '—'}</td>
                          <td className="ia-bench-num">{row.p90 != null ? `${row.p90}m` : '—'}</td>
                          <td className="ia-bench-num">{row.changes}</td>
                          <td className="ia-bench-num">{row.falseConfirmations}</td>
                          <td className="ia-bench-num">{row.doubleAllocations}</td>
                          <td className="ia-bench-num">{row.p95RankMs.toFixed(3)}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="ia-card">
            <div>
              <h2>Honest P2 vs P3 paired trade-off</h2>
              <p className="ia-muted">
                Head-to-head comparison on the standard suite showing both where Arrival Window (P3) closes
                faster and where stricter horizon checking leaves cases unresolved compared with P2.
              </p>
            </div>
            <div className="ia-bench-strip">
              <div className="ia-bench-stat is-good">
                <small>Faster (P3 &lt; P2)</small>
                <strong>{data.pairedCounts.faster}</strong>
              </div>
              <div className="ia-bench-stat">
                <small>Tied (P3 = P2)</small>
                <strong>{data.pairedCounts.tied}</strong>
              </div>
              <div className="ia-bench-stat is-warn">
                <small>Slower (P3 &gt; P2)</small>
                <strong>{data.pairedCounts.slower}</strong>
              </div>
              <div className="ia-bench-stat is-bad">
                <small>P2 only (P3 unresolved)</small>
                <strong>{data.pairedCounts.p2Only}</strong>
              </div>
              <div className="ia-bench-stat is-good">
                <small>P3 only</small>
                <strong>{data.pairedCounts.p3Only}</strong>
              </div>
              <div className="ia-bench-stat">
                <small>Neither resolved</small>
                <strong>{data.pairedCounts.neither}</strong>
              </div>
            </div>

            <div className="ia-bench-callout" role="note">
              <h3>Reading the P2 vs P3 trade-off</h3>
              <ul>
                <li>
                  <strong>Why P3 leaves more cases unresolved ({p3Standard?.unresolved ?? '—'} vs {p2Standard?.unresolved ?? '—'} on standard):</strong>{' '}
                  <code>P2</code> masks valid <code>availableThrough</code> horizons to{' '}
                  <code>START + 180m</code> during ranking only, keeping present capacity, freshness,
                  and claims. <code>P3</code> runs the unmodified <code>decide()</code> arrival-horizon
                  gate and refuses to commit when latest ETA exceeds the reported horizon — trading
                  forced completions (10 <code>peak</code> cases plus <code>closure-8</code> on{' '}
                  <code>standard</code>, alongside the same 10 <code>feed loss</code> cases) for safer
                  manual escalation.
                </li>
                <li>
                  <strong>Why <code>reached</code> can differ from <code>completed</code> (e.g. P3 {p3Standard?.reached ?? '—'} reached vs {p3Standard?.completed ?? '—'} completed):</strong>{' '}
                  <code>reached</code> counts every run where <code>doors.length &gt; 0</code> (the crew
                  physically reached a first hospital door), while <code>completed</code> counts only
                  runs with <code>handoff !== null</code>. If a crew is turned away at the first door
                  and no remaining facility qualifies under the policy&apos;s gate (as in{' '}
                  <code>closure-8</code>, where B loses its slot after extending and C&apos;s horizon is
                  too short), the run increments <code>reached</code> and <code>failed</code> without
                  completing.
                </li>
                <li>
                  <strong>Why <code>falseGreen</code> can still occur under P3 ({p3Standard?.falseConfirmations ?? '—'} on standard):</strong>{' '}
                  <code>observeLabel()</code> flags a sampled <code>confirmed</code> P3 window
                  whenever the alert is expired/unaccepted or <code>!ready(h)</code> at a post-reply
                  checkpoint or arrival. Because <code>rank()</code> never sees the hidden physical loss
                  tape (unreported admissions at minutes 7–18, or 16–24 in <code>closure</code>), a
                  valid arrival window proves timing coverage — not protection against silent walk-ins.
                </li>
              </ul>
            </div>

            <div className="ia-bench-two">
              <div>
                <h3 style={{ fontSize: 12.5, marginBottom: 6, color: 'var(--forest)' }}>
                  Sample faster closure cases (P3 faster)
                </h3>
                {data.sampleFaster.length === 0 ? (
                  <p className="ia-muted">No faster cases recorded.</p>
                ) : (
                  <ul className="ia-bench-cases">
                    {data.sampleFaster.map((p) => (
                      <li key={p.id}>
                        <span>{p.id}</span>
                        <span className="ia-chip ia-chip-ok">
                          P2 {p.p2 ?? '—'}m → P3 {p.p3 ?? '—'}m ({p.delta}m)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 style={{ fontSize: 12.5, marginBottom: 6, color: 'var(--forest)' }}>
                  Sample P3 loss cases (P2 resolved, P3 unresolved)
                </h3>
                {data.sampleLosses.length === 0 ? (
                  <p className="ia-muted">No P3-only unresolved cases recorded.</p>
                ) : (
                  <ul className="ia-bench-cases">
                    {data.sampleLosses.map((p) => (
                      <li key={p.id}>
                        <span>{p.id}</span>
                        <span className="ia-chip ia-chip-bad">
                          P2 {p.p2 ?? '—'}m · P3 unresolved
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          <div className="ia-bench-grid-bottom">
            <section className="ia-card">
              <div>
                <h2>Per-category breakdown (standard)</h2>
                <p className="ia-muted">Completed / first-refusal count out of 10 runs per category.</p>
              </div>
              <div className="ia-bench-scroll">
                <table className="ia-bench-cat-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      {POLICIES.map((p) => (
                        <th key={p} className="ia-bench-num">
                          {p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.categories.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="ia-muted">
                          No category breakdown available.
                        </td>
                      </tr>
                    ) : (
                      data.categories.map((cat) => (
                        <tr key={cat.category}>
                          <td>{cat.category}</td>
                          {POLICIES.map((p) => {
                            const cell = cat.policies[p]
                            return (
                              <td key={p} className="ia-bench-num">
                                {cell ? `${cell.completed} / ${cell.failed}` : '—'}
                              </td>
                            )
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="ia-card">
              <div>
                <h2>Offline queue recovery</h2>
                <p className="ia-muted">
                  Simulated IndexedDB outbox replay with dropped attempts and reconnect recovery.
                </p>
              </div>
              {data.offline ? (
                <div className="ia-bench-offline">
                  <div className="ia-bench-stat">
                    <small>Events</small>
                    <strong>{data.offline.events}</strong>
                  </div>
                  <div className="ia-bench-stat">
                    <small>Attempts</small>
                    <strong>{data.offline.attempts}</strong>
                  </div>
                  <div className={'ia-bench-stat ' + (data.offline.pending === 0 ? 'is-good' : 'is-warn')}>
                    <small>Pending</small>
                    <strong>{data.offline.pending}</strong>
                  </div>
                  <div className={'ia-bench-stat ' + (data.offline.lost === 0 ? 'is-good' : 'is-bad')}>
                    <small>Lost</small>
                    <strong>{data.offline.lost}</strong>
                  </div>
                </div>
              ) : (
                <p className="ia-muted">No offline recovery summary in benchmark artifact.</p>
              )}
              <p className="ia-muted" style={{ fontSize: 11.5 }}>
                Synthetic simulation inputs only — does not measure clinical efficacy.
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
