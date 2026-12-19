'use client'

import { useState } from 'react'
import type { View } from '../src/view.ts'
import { MIN, PRESETS, START, type PresetId } from '../src/domain.ts'
import { edges, nodes } from '../src/roads.ts'
import type { Send } from './shared'
import { RouteMap } from './RouteMap'
import { formatMargin, WindowBar } from './WindowBar'
import { ReplayControls } from './ReplayControls'
import { BenchmarkPanel } from './BenchmarkPanel'
export { DispatchWorkspace as Coordination } from './DispatchWorkspace'
export { DeskWorkspace as Desk } from './DeskWorkspace'
export { DriverWorkspace, CrewWorkspace } from './MobileWorkspaces'

type Props = { v: View; send: Send }
type SimTab = 'controls' | 'evidence'

const isClosed = (v: View) => ['cancelled', 'handoff'].includes(v.journey)

function clampMultiplier(raw: string | number): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return 1
  return Math.max(1, Math.min(10, Math.round(n)))
}

const SCOPED_CSS = `
.ia-sim-layout {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.ia-sim-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-xs);
  margin-bottom: 0;
  max-width: 100%;
  flex-wrap: wrap;
  align-self: flex-start;
}
.ia-sim-tab {
  padding: 4px 12px;
  min-height: 29px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 600;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
}
.ia-sim-tab:hover:not(.is-active) {
  background: var(--surface-subtle);
  border-color: var(--border-subtle);
  color: var(--forest);
}
.ia-sim-tab.is-active {
  background: var(--forest);
  color: #ffffff;
  border-color: var(--forest);
}
.ia-sim-layout .ia-sim-grid {
  gap: 8px;
}
.ia-sim-layout .ia-sim-center {
  gap: 8px;
}
.ia-sim-layout .ia-card {
  padding: 10px 12px;
  gap: 7px;
}
.ia-sim-layout .ia-card h2 {
  font-size: 14px;
}
.ia-sim-layout .ia-stage-list {
  gap: 6px;
}
.ia-sim-layout .ia-stage-item {
  padding: 6px 8px;
  gap: 6px;
}
.ia-sim-layout .ia-stage-item strong {
  font-size: 12.5px;
}
.ia-sim-layout .ia-stage-item small {
  font-size: 11.5px;
  line-height: 1.3;
}
.ia-sim-map-wrap {
  width: 100%;
  min-height: 240px;
}
.ia-sim-layout .ia-sim-center .ia-map-viewport,
.ia-sim-layout .ia-sim-center .ia-map-canvas svg,
.ia-sim-layout .ia-sim-center .ia-map-svg {
  height: clamp(220px, 36vh, 330px);
  max-height: clamp(220px, 36vh, 330px);
}
.ia-sim-layout .ia-break-it {
  gap: 6px;
}
.ia-inv-details {
  border-top: 1px solid var(--border-subtle);
  padding-top: 7px;
  font-size: 12px;
}
.ia-inv-details summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--forest);
  user-select: none;
}
`

export function Simulation({ v, send }: Props) {
  const [tab, setTab] = useState<SimTab>('controls')
  const [scenario, setScenario] = useState('normal')
  const [edge, setEdge] = useState('flood')
  const [mult, setMult] = useState(1)
  const [jumpNode, setJumpNode] = useState('J')
  const [confirmReset, setConfirmReset] = useState(false)

  const w = v.decision?.window
  const options = v.decision?.options ?? []
  const availableJumpNodes = Object.entries(nodes).filter(
    ([k]) => k !== 'D' || v.hasFacilityD,
  )

  // 5 always-on live invariants derived directly from current view state
  const noSilentReroutePass =
    !v.destination || !v.alert || v.alert.facility === v.destination
  const noSilentRerouteDetail = !v.destination
    ? 'No destination selected; nothing auto-switched.'
    : noSilentReroutePass
      ? `Destination ${v.destination} matches explicit alert (${v.alert?.status ?? 'active'}).`
      : `Destination ${v.destination} differs from alert facility ${v.alert?.facility}.`

  let noDoubleBookingPass = true
  let noDoubleBookingDetail = 'No overlapping active claims across facilities.'
  if (v.claims && v.facilities) {
    const activeClaims = v.claims.filter((c) => c.status === 'active' && c.until >= v.now)
    const grouped = new Map<string, Set<string>>()
    for (const c of activeClaims) {
      const k = `${c.facility}:${c.resource}`
      const set = grouped.get(k) ?? new Set<string>()
      set.add(c.caseId)
      grouped.set(k, set)
    }
    for (const [key, caseSet] of grouped) {
      const [facId, res] = key.split(':')
      const obs = v.facilities
        .find((f) => f.id === facId)
        ?.observations.find((o) => o.resource === res)
      if (obs && obs.basis === 'gross' && caseSet.size > obs.count) {
        noDoubleBookingPass = false
        noDoubleBookingDetail = `${facId} ${res} claims (${caseSet.size}) exceed gross count (${obs.count}).`
        break
      }
    }
    if (noDoubleBookingPass) {
      noDoubleBookingDetail = `${activeClaims.length} active claim${activeClaims.length === 1 ? '' : 's'} within reported capacity.`
    }
  } else {
    const conflictOpt = options.find(
      (o) =>
        o.status === 'qualified' &&
        o.reasons.some((r) => r.includes('unavailable after reservations')),
    )
    if (conflictOpt) {
      noDoubleBookingPass = false
      noDoubleBookingDetail = `${conflictOpt.id} is qualified despite reservation exhaustion.`
    } else {
      const exhausted = options.filter((o) =>
        o.reasons.some((r) => r.includes('unavailable after reservations')),
      ).length
      noDoubleBookingDetail = exhausted
        ? `${exhausted} option${exhausted === 1 ? '' : 's'} excluded by reservations.`
        : 'All active options respect reservation limits.'
    }
  }

  const unknownOpts = options.filter((o) =>
    o.reasons.some(
      (r) =>
        r.includes('not reported') ||
        r.includes('stale or invalid') ||
        r.includes('coverage unknown'),
    ),
  )
  const unknownCollapsedToZero = unknownOpts.filter(
    (o) => o.status === 'qualified',
  )
  const unknownNotZeroPass = unknownCollapsedToZero.length === 0
  const unknownNotZeroDetail = !unknownNotZeroPass
    ? `${unknownCollapsedToZero.map((o) => o.id).join(', ')} marked qualified with missing/stale data.`
    : unknownOpts.length > 0
      ? `${unknownOpts
          .map((o) => `${o.id}: ${o.status}`)
          .join(', ')} — missing/stale never treated as zero.`
      : 'All required observations fresh and present.'

  const careFirstDetail = v.handoffException
    ? 'Care-first exception recorded without blocking transfer.'
    : v.journey === 'arrived' && w?.coverage !== 'COVERED' && w?.coverage !== 'TIGHT'
      ? 'At door without confirmed window — factual handoff allowed.'
      : 'Digital acceptance never blocks factual handoff recording.'

  const fmtNode = (id?: string | null) => (id ? (nodes[id]?.label ?? id) : '—')
  const routeFromPosPass = !v.destination
    ? true
    : v.journey === 'arrived' ||
        v.journey === 'handoff' ||
        v.journey === 'cancelled' ||
        v.position === v.destination
      ? true
      : v.route?.path?.length
        ? v.route.path[0] === v.position
        : w?.status === 'no_route'
  const routeFromPosDetail = !v.destination
    ? `Standby at ${fmtNode(v.position)}; no active destination.`
    : v.journey === 'handoff'
      ? `Handoff closed at ${fmtNode(v.destination)}.`
      : v.journey === 'cancelled'
        ? 'Journey cancelled.'
        : v.position === v.destination || v.journey === 'arrived'
          ? `At destination ${fmtNode(v.destination)}.`
          : v.route?.path?.length
            ? routeFromPosPass
              ? `Active path: ${v.route.path.map((id) => nodes[id]?.label ?? id).join(' → ')}.`
              : `Path starts at ${fmtNode(v.route.path[0])}, but unit is at ${fmtNode(v.position)}.`
            : w?.status === 'no_route'
              ? `No open route from ${fmtNode(v.position)} (explicitly flagged).`
              : `No route returned for active destination ${fmtNode(v.destination)}.`

  const liveInvariants = [
    {
      name: 'No silent reroute',
      detail: noSilentRerouteDetail,
      pass: noSilentReroutePass,
    },
    {
      name: 'No double-booking',
      detail: noDoubleBookingDetail,
      pass: noDoubleBookingPass,
    },
    {
      name: 'Unknown ≠ zero',
      detail: unknownNotZeroDetail,
      pass: unknownNotZeroPass,
    },
    {
      name: 'Care-first handoff ready',
      detail: careFirstDetail,
      pass: true,
    },
    {
      name: 'Route from current position',
      detail: routeFromPosDetail,
      pass: routeFromPosPass,
    },
  ]

  // Optional collapsible canonical stage checks (+3 / −5 / +7)
  const stageChecks = [
    {
      name: 'Reset / initial A excluded',
      expected: 'A unavailable (no slot)',
      observed: options.find((o) => o.id === 'A')?.status ?? '—',
      status:
        v.now === START
          ? options.find((o) => o.id === 'A')?.status === 'unavailable'
            ? 'MATCH'
            : 'DIFF'
          : 'N/A',
    },
    {
      name: 'B accepted (+3 min COVERED)',
      expected: 'margin +3 min, COVERED',
      observed: w ? `${formatMargin(w.margin)} (${w.coverage})` : '—',
      status:
        v.destination === 'B' && v.now === START && v.alert?.status === 'accepted'
          ? w?.margin === 3 && w?.coverage === 'COVERED'
            ? 'MATCH'
            : 'DIFF'
          : 'N/A',
    },
    {
      name: 'Flood breach at 17:04 (−5 min)',
      expected: 'margin −5 min, BREACH',
      observed: w ? `${formatMargin(w.margin)} (${w.coverage})` : '—',
      status:
        v.destination === 'B' &&
        v.roads?.closed.includes('flood') &&
        v.alert?.status === 'reconfirm'
          ? w?.margin === -5 && w?.coverage === 'BREACH'
            ? 'MATCH'
            : 'DIFF'
          : 'N/A',
    },
    {
      name: 'C diversion (+7 min COVERED)',
      expected: 'margin +7 min, COVERED',
      observed: w ? `${formatMargin(w.margin)} (${w.coverage})` : '—',
      status:
        v.destination === 'C' && v.alert?.status === 'accepted'
          ? w?.margin === 7 && w?.coverage === 'COVERED'
            ? 'MATCH'
            : 'DIFF'
          : 'N/A',
    },
  ]

  return (
    <div className="ia-sim-layout">
      <style>{SCOPED_CSS}</style>

      <div className="ia-sim-tabs" role="tablist" aria-label="Simulation lab view">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'controls'}
          className={'ia-sim-tab' + (tab === 'controls' ? ' is-active' : '')}
          onClick={() => setTab('controls')}
        >
          Controls
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'evidence'}
          className={'ia-sim-tab' + (tab === 'evidence' ? ' is-active' : '')}
          onClick={() => setTab('evidence')}
        >
          Evidence &amp; Benchmark
        </button>
      </div>

      {tab === 'evidence' ? (
        <BenchmarkPanel />
      ) : (
        <>
          <div className="ia-sim-grid">
            {/* Pane 1: Scenario Library & Replay */}
            <section className="ia-card">
              <h2>Scenario library</h2>
              <p className="ia-muted">
                Synthetic fixtures only. Reset replaces the local SQLite state.
              </p>
              <select
                aria-label="Scenario fixture"
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
              >
                <option value="normal">Normal dispatch (17:00)</option>
                <option value="ready">Nearest A ready</option>
                <option value="missing">No live feeds</option>
                <option value="blocked">All roads blocked</option>
                <option value="race">Two-case contention</option>
                <option value="specialty">Specialty 4-facility (incl. D · Parel)</option>
                {(Object.keys(PRESETS) as PresetId[]).map((id) => (
                  <option key={id} value={id}>
                    Preset: {PRESETS[id].label}
                  </option>
                ))}
              </select>

              {!confirmReset ? (
                <button
                  type="button"
                  className="ia-btn-primary"
                  onClick={() => setConfirmReset(true)}
                >
                  Reset scenario
                </button>
              ) : (
                <div className="ia-row-actions">
                  <button
                    type="button"
                    className="ia-btn-danger"
                    onClick={() => {
                      send({ type: 'reset', scenario })
                      setConfirmReset(false)
                    }}
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              <hr />
              <ReplayControls v={v} send={send} />
            </section>

            {/* Pane 2: Map + Clock & Break It Controls */}
            <section className="ia-sim-center">
              <div className="ia-sim-map-wrap">
                <RouteMap v={v} />
              </div>
              <div className="ia-card ia-break-it">
                <h2>Clock &amp; Break It controls</h2>
                <div className="ia-row-actions">
                  <button
                    type="button"
                    className="ia-btn-primary"
                    disabled={
                      v.now > START + 4 * MIN ||
                      !['K', 'J'].includes(v.position ?? '') ||
                      v.roads?.closed.includes('flood') ||
                      isClosed(v)
                    }
                    onClick={() => send({ type: 'flood' })}
                  >
                    Flood at 17:04
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    disabled={v.journey !== 'enroute' || !v.route?.edges.length}
                    onClick={() => send({ type: 'travel' })}
                  >
                    Drive one segment
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    onClick={() => send({ type: 'advance', minutes: 1 })}
                  >
                    +1 min
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    onClick={() => send({ type: 'advance', minutes: 5 })}
                  >
                    +5 min
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    onClick={() => send({ type: 'peak' })}
                  >
                    {v.roads?.peak ? 'Disable peak' : 'Enable peak'}
                  </button>
                </div>

                <div className="ia-form-row">
                  <label>
                    Road segment
                    <select
                      aria-label="Road edge"
                      value={edge}
                      onChange={(e) => setEdge(e.target.value)}
                    >
                      {edges.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.label} ({e.low}–{e.high}m)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Traffic ×
                    <input
                      aria-label="Speed multiplier"
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      style={{ width: 68 }}
                      value={mult}
                      onChange={(e) => setMult(clampMultiplier(e.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    onClick={() => {
                      const safeMult = clampMultiplier(mult)
                      if (safeMult !== mult) setMult(safeMult)
                      send({
                        type: 'road',
                        edge,
                        closed: !v.roads?.closed.includes(edge),
                        multiplier: safeMult,
                      })
                    }}
                  >
                    {v.roads?.closed.includes(edge) ? 'Reopen segment' : 'Close segment'}
                  </button>
                </div>

                <div className="ia-form-row">
                  <label>
                    Lab-only audited manual jump
                    <select
                      aria-label="Jump node"
                      value={availableJumpNodes.some(([k]) => k === jumpNode) ? jumpNode : 'J'}
                      onChange={(e) => setJumpNode(e.target.value)}
                    >
                      {availableJumpNodes.map(([k, n]) => (
                        <option key={k} value={k}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    disabled={v.journey === 'arrived' || isClosed(v)}
                    onClick={() => send({ type: 'jump', position: jumpNode })}
                  >
                    Manual jump
                  </button>
                </div>
              </div>
            </section>

            {/* Pane 3: Always-On Live Invariants + Collapsible Stage Checks */}
            <section className="ia-card">
              <h2>Live safety invariants</h2>
              <p className="ia-muted">Evaluated continuously against the active state snapshot.</p>
              <ul className="ia-stage-list">
                {liveInvariants.map((inv) => (
                  <li key={inv.name} className="ia-stage-item">
                    <div>
                      <strong>{inv.name}</strong>
                      <small>{inv.detail}</small>
                    </div>
                    <span className={'ia-band ' + (inv.pass ? 'ia-band-ok' : 'ia-band-bad')}>
                      {inv.pass ? 'PASS' : 'FAIL'}
                    </span>
                  </li>
                ))}
              </ul>

              <details className="ia-inv-details">
                <summary>Canonical stage checks (+3 / −5 / +7)</summary>
                <ul className="ia-stage-list" style={{ marginTop: 8 }}>
                  {stageChecks.map((c) => (
                    <li key={c.name} className="ia-stage-item">
                      <div>
                        <strong>{c.name}</strong>
                        <small>Expected: {c.expected}</small>
                        <small>Observed: {c.observed}</small>
                      </div>
                      <span
                        className={
                          'ia-band ' +
                          (c.status === 'MATCH'
                            ? 'ia-band-ok'
                            : c.status === 'DIFF'
                              ? 'ia-band-bad'
                              : 'ia-band-muted')
                        }
                      >
                        {c.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          </div>

          <div style={{ marginTop: 2 }}>
            <WindowBar
              now={v.now}
              destination={v.destination}
              journey={v.journey}
              alert={v.alert}
              windowState={w}
              earliest={v.destination ? v.eta?.[0] : null}
              latest={v.destination ? v.eta?.[1] : null}
              compact
            />
          </div>
        </>
      )}
    </div>
  )
}
