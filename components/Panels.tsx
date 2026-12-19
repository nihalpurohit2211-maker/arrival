'use client'

import { useState } from 'react'
import type { View } from '../src/view.ts'
import { MIN, PRESETS, START, type PresetId } from '../src/domain.ts'
import { edges, nodes } from '../src/roads.ts'
import type { Send } from './shared'
import { RouteMap } from './RouteMap'
import { formatMargin, WindowBar } from './WindowBar'
import { ReplayControls } from './ReplayControls'
export { DispatchWorkspace as Coordination } from './DispatchWorkspace'
export { DeskWorkspace as Desk } from './DeskWorkspace'
export { DriverWorkspace, CrewWorkspace } from './MobileWorkspaces'

type Props = { v: View; send: Send }
const isClosed = (v: View) => ['cancelled', 'handoff'].includes(v.journey)

export function Simulation({ v, send }: Props) {
  const [scenario, setScenario] = useState('normal')
  const [edge, setEdge] = useState('flood')
  const [mult, setMult] = useState(1)
  const [jumpNode, setJumpNode] = useState('J')
  const [confirmReset, setConfirmReset] = useState(false)

  const w = v.decision?.window
  const availableJumpNodes = Object.entries(nodes).filter(
    ([k]) => k !== 'D' || v.hasFacilityD,
  )

  // Stage-bound assertions: only evaluate checks applicable to current state, N/A otherwise
  const stageChecks = [
    {
      name: 'Reset / initial A excluded',
      expected: 'A unavailable (no slot)',
      observed: v.decision?.options.find((o) => o.id === 'A')?.status ?? '—',
      status:
        v.now === START
          ? v.decision?.options.find((o) => o.id === 'A')?.status === 'unavailable'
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
        v.destination === 'B' && v.roads?.closed.includes('flood') && v.alert?.status === 'reconfirm'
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
      <div className="ia-sim-grid">
        {/* Pane 1: Scenario Library & Replay */}
        <section className="ia-card">
          <h2>Scenario library</h2>
          <p className="ia-muted">Synthetic fixtures only. Reset replaces the local SQLite state.</p>
          <select aria-label="Scenario fixture" value={scenario} onChange={(e) => setScenario(e.target.value)}>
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
            <button type="button" className="ia-btn-primary" onClick={() => setConfirmReset(true)}>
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
              <button type="button" className="ia-btn-sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          )}

          <hr />
          <ReplayControls v={v} send={send} />
        </section>

        {/* Pane 2: Map + Clock & Break It Controls */}
        <section className="ia-sim-center">
          <RouteMap v={v} />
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
              <button type="button" className="ia-btn-sm" onClick={() => send({ type: 'advance', minutes: 1 })}>
                +1 min
              </button>
              <button type="button" className="ia-btn-sm" onClick={() => send({ type: 'advance', minutes: 5 })}>
                +5 min
              </button>
              <button type="button" className="ia-btn-sm" onClick={() => send({ type: 'peak' })}>
                {v.roads?.peak ? 'Disable peak' : 'Enable peak'}
              </button>
            </div>

            <div className="ia-form-row">
              <label>
                Road segment
                <select aria-label="Road edge" value={edge} onChange={(e) => setEdge(e.target.value)}>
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
                  style={{ width: 68 }}
                  value={mult}
                  onChange={(e) => setMult(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                className="ia-btn-sm"
                onClick={() =>
                  send({
                    type: 'road',
                    edge,
                    closed: !v.roads?.closed.includes(edge),
                    multiplier: mult,
                  })
                }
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

        {/* Pane 3: Stage-bound Observed vs Expected */}
        <section className="ia-card">
          <h2>Stage-bound verification</h2>
          <p className="ia-muted">
            Checks evaluate only at their applicable stage; out-of-stage checks show N/A.
          </p>
          <ul className="ia-stage-list">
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
        </section>
      </div>

      {/* N-02: full-width arrival window below the grid instead of crushed inside the 310px rail */}
      <div style={{ marginTop: 10 }}>
        <WindowBar
          now={v.now}
          destination={v.destination}
          journey={v.journey}
          alert={v.alert}
          windowState={w}
          earliest={v.destination ? v.eta?.[0] : null}
          latest={v.destination ? v.eta?.[1] : null}
        />
      </div>
    </div>
  )
}
