'use client'

import { useEffect, useMemo, useState } from 'react'
import { PRESETS, type Needs, type PresetId, type Resource } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { edges, nodes } from '../src/roads.ts'
import { evaluateFixAge, startDeviceGpsWatch, type GpsFix } from '../src/gps.ts'
import { time, type Send } from './shared'
import { RouteMap } from './RouteMap'
import { WindowBar } from './WindowBar'
import { RESOURCE_GROUPS, RESOURCE_META, resourceLabel, resourceShort } from './resources'
import { humanizeHandoffReason } from './AuditTimeline'

type WorkspaceProps = {
  v: View
  send: Send
  offline: boolean
  pending: number
}

const EXCEPTION_REASONS = [
  'No desk acceptance recorded',
  'Commitment expired',
  'Readiness feed unconfirmed',
  'Immediate clinical urgency',
] as const

const PRESET_ORDER: PresetId[] = [
  'cardiac',
  'stroke',
  'trauma',
  'gsw',
  'obstetric',
  'respiratory',
  'special',
  'standard',
]

function isClosed(v: View) {
  return v.journey === 'cancelled' || v.journey === 'handoff'
}

// Human labels for raw journey tokens displayed in the crew UI.
const JOURNEY_LABELS: Record<View['journey'], string> = {
  open: 'Coordinating',
  enroute: 'En route',
  arrived: 'Arrived',
  handoff: 'Handed over',
  cancelled: 'Cancelled',
}

// Human place label (e.g. "C · Chembur"); never expose raw single-letter node IDs.
function placeLabel(id: string | null | undefined): string {
  if (!id) return '—'
  return nodes[id]?.label ?? id
}

// Short place name for route prose (e.g. "Chembur" instead of "C · Chembur").
function placeName(id: string): string {
  return placeLabel(id).replace(/^[A-D] · /, '')
}

// Deduplicated outgoing checkpoints from current node, excluding 'D' when D is absent from scenario.
function computeNextNodes(v: View): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const e of edges) {
    if (e.from !== v.position) continue
    if (v.roads?.closed.includes(e.id)) continue
    if (e.to === 'D' && !v.hasFacilityD) continue
    if (seen.has(e.to)) continue
    seen.add(e.to)
    out.push(e.to)
  }
  const onRoute = v.route?.path[1] ?? null
  if (onRoute && out.includes(onRoute)) {
    return [onRoute, ...out.filter((n) => n !== onRoute)]
  }
  return out
}

function initialGpsFix(): GpsFix {
  return {
    mode: 'simulated',
    status: 'simulated',
    lat: null,
    lng: null,
    accuracy: null,
    capturedAt: null,
    receivedAt: null,
    outsideCoverage: false,
  }
}

function formatAgeSec(capturedAt: number | null, nowMs: number): string | null {
  if (capturedAt == null || nowMs <= 0) return null
  const sec = Math.max(0, Math.round((nowMs - capturedAt) / 1000))
  return `${sec}s ago`
}

export function DriverWorkspace({ v, send, offline, pending }: WorkspaceProps) {
  const [largeText, setLargeText] = useState(false)
  const [seenRouteKey, setSeenRouteKey] = useState<string | null>(null)
  const [manualReported, setManualReported] = useState(false)
  const [earlyArriveNote, setEarlyArriveNote] = useState<string | null>(null)
  const [gpsEnabled, setGpsEnabled] = useState(false)
  const [gpsFix, setGpsFix] = useState<GpsFix>(initialGpsFix)
  const [nowMs, setNowMs] = useState(0)

  useEffect(() => {
    setNowMs(Date.now())
    if (!gpsEnabled) {
      setGpsFix(initialGpsFix())
      return
    }
    const stop = startDeviceGpsWatch((fix) => {
      setNowMs(Date.now())
      setGpsFix(fix)
    })
    const ageTimer = setInterval(() => {
      const t = Date.now()
      setNowMs(t)
      setGpsFix((prev) => evaluateFixAge(prev, t))
    }, 5000)
    return () => {
      stop()
      clearInterval(ageTimer)
    }
  }, [gpsEnabled])

  // Clear early arrival caution once the vehicle reaches destination or closes
  useEffect(() => {
    if (v.journey === 'arrived' || isClosed(v) || (v.destination && v.position === v.destination)) {
      setEarlyArriveNote(null)
    }
  }, [v.journey, v.position, v.destination])

  const routeKey = `${v.destination ?? ''}|${v.route?.edges.join(',') ?? ''}|${v.journey}`
  const showChangeBanner = Boolean(
    v.destination && v.journey === 'enroute' && seenRouteKey !== routeKey,
  )

  const agedFix = nowMs > 0 ? evaluateFixAge(gpsFix, nowMs) : gpsFix
  const locationMode = agedFix.mode === 'device' ? 'DEVICE' : manualReported ? 'MANUAL' : 'SIMULATED'
  const ageLabel = agedFix.mode === 'device' ? formatAgeSec(agedFix.capturedAt, nowMs) : null

  const nextNodes = computeNextNodes(v)
  const onRouteNext = v.route?.path[1] ?? null

  return (
    <div className={'ia-driver-shell aw-mw-driver' + (largeText ? ' ia-large-text' : '')}>
      <style>{`
        .aw-mw-driver {
          min-height: calc(100vh - 20px);
          max-width: 100%;
          min-width: 0;
        }
        .aw-mw-driver .ia-driver-top {
          min-width: 0;
        }
        .aw-mw-driver .ia-driver-top h1,
        .aw-mw-driver .ia-driver-eta strong {
          overflow-wrap: anywhere;
        }
        .aw-mw-driver .ia-driver-top-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
        }
        .aw-mw-route-hint {
          font-size: 11.5px;
          color: var(--approved);
          font-weight: 600;
        }
        .aw-mw-caution {
          background: #fdf4e3;
          border: 1px solid #ebd2a4;
          color: #6b450b;
          padding: 8px 12px;
          border-radius: 8px;
          font-size: 12.5px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .aw-mw-meta-line {
          color: var(--muted);
          font-size: 11.5px;
        }
        @media (max-width: 420px) {
          .aw-mw-driver .ia-driver-top {
            padding: 8px 10px;
          }
          .aw-mw-driver .ia-driver-top h1,
          .aw-mw-driver .ia-driver-eta strong {
            font-size: 17px;
          }
        }
      `}</style>

      <header className="ia-driver-top">
        <div style={{ minWidth: 0 }}>
          <small>Approved destination</small>
          <h1>{v.destination ? nodes[v.destination]?.label ?? v.destination : 'Awaiting dispatch'}</h1>
        </div>
        <div className="ia-driver-eta">
          <small>Expected arrival</small>
          <strong>{v.eta ? `${time(v.eta[0])}–${time(v.eta[1])}` : '—'}</strong>
        </div>
        <div className="ia-driver-top-actions">
          <span className="ia-chip ia-chip-neutral">v{v.version}</span>
          <button type="button" className="ia-btn-sm" onClick={() => setLargeText((x) => !x)}>
            {largeText ? 'Standard text' : 'Large text'}
          </button>
          <a className="ia-btn-sm" href="/#seats">
            Switch role
          </a>
        </div>
      </header>

      {showChangeBanner && (
        <div className="ia-driver-banner" role="status">
          <span>
            Approved route to <strong>{placeLabel(v.destination)}</strong>{' '}
            ({v.route?.path.map(placeName).join(' → ') || 'See map'})
          </span>
          <button
            type="button"
            className="ia-btn-primary ia-btn-sm"
            onClick={() => setSeenRouteKey(routeKey)}
          >
            Seen
          </button>
        </div>
      )}

      {earlyArriveNote && (
        <div className="aw-mw-caution" role="status">
          <span>{earlyArriveNote}</span>
          <button type="button" className="ia-btn-sm" onClick={() => setEarlyArriveNote(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="ia-driver-map">
        <RouteMap v={v} fullBleed gpsFix={agedFix} />
      </div>

      <footer className="ia-driver-signals" aria-label="Driver status indicators">
        {/* Card 1: Location */}
        <div className="ia-signal-card">
          <small>Location ({locationMode})</small>
          <strong>
            {agedFix.mode === 'device'
              ? agedFix.status === 'fresh' || agedFix.status === 'low_accuracy'
                ? `${agedFix.lat?.toFixed(4)}, ${agedFix.lng?.toFixed(4)}${agedFix.accuracy != null ? ` (±${agedFix.accuracy}m)` : ''}`
                : agedFix.status === 'acquiring'
                  ? 'Acquiring GPS fix…'
                  : agedFix.status === 'stale'
                    ? 'GPS fix stale'
                    : agedFix.status
              : `${nodes[v.position ?? '']?.label ?? '—'} · ${time(v.positionAt)}`}
          </strong>
          {agedFix.mode === 'device' && (ageLabel || agedFix.accuracy != null) && (
            <span className="aw-mw-meta-line">
              {agedFix.accuracy != null ? `Accuracy ±${agedFix.accuracy}m` : ''}
              {agedFix.accuracy != null && ageLabel ? ' · ' : ''}
              {ageLabel ?? ''}
            </span>
          )}
          {agedFix.mode === 'device' && agedFix.outsideCoverage && (
            <span className="ia-chip ia-chip-warn" style={{ alignSelf: 'flex-start' }}>
              Outside simulated coverage
            </span>
          )}
          {agedFix.mode === 'device' && agedFix.errorMessage && (
            <span className="ia-text-bad" style={{ fontSize: 11.5 }}>
              {agedFix.errorMessage}
            </span>
          )}
          <button
            type="button"
            className="ia-btn-sm"
            onClick={() => setGpsEnabled((g) => !g)}
          >
            {gpsEnabled ? 'Use simulated' : 'Enable Device GPS'}
          </button>
        </div>

        {/* Card 2: Network */}
        <div className="ia-signal-card">
          <small>Network</small>
          <strong className={offline ? 'ia-text-bad' : ''}>
            {offline ? 'Disconnected' : 'Connected'}
          </strong>
          {pending > 0 ? (
            <span className="ia-chip ia-chip-warn" style={{ alignSelf: 'flex-start' }}>
              Pending updates · {pending}
            </span>
          ) : (
            <span className="aw-mw-meta-line">All updates acknowledged</span>
          )}
          <span className="aw-mw-meta-line">
            v{v.version} · {time(v.updatedAt)} IST
          </span>
        </div>

        {/* Card 3: Map / Route & Checkpoints */}
        <div className="ia-signal-card">
          <small>Map / Route</small>
          <strong>
            {v.route ? 'Local map ready' : v.destination ? 'No safe route' : 'Standing by'}
          </strong>
          {onRouteNext && nextNodes.includes(onRouteNext) && (
            <span className="aw-mw-route-hint">
              On-route next: {nodes[onRouteNext]?.label ?? onRouteNext}
            </span>
          )}
          <div className="ia-row-actions">
            {nextNodes.map((n) => {
              const isPrimary = n === onRouteNext
              return (
                <button
                  key={n}
                  type="button"
                  className={isPrimary ? 'ia-btn-primary' : 'ia-btn-secondary'}
                  disabled={v.journey === 'arrived' || isClosed(v)}
                  title={isPrimary ? `Next checkpoint on approved route (${placeLabel(n)})` : placeLabel(n)}
                  onClick={() => {
                    setManualReported(true)
                    send({ type: 'position', position: n })
                  }}
                >
                  Report at {placeLabel(n)}
                </button>
              )
            })}
            {v.journey === 'enroute' && v.destination && (
              <button
                type="button"
                className="ia-btn-secondary"
                onClick={() => {
                  if (v.position !== v.destination) {
                    setEarlyArriveNote(
                      `Vehicle last reported at ${v.position ? placeName(v.position) : 'last checkpoint'}, not yet at ${placeName(v.destination!)}. Confirm door location with clinical crew.`,
                    )
                  }
                  send({ type: 'arrive' })
                }}
              >
                Arrive
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}

export function CrewWorkspace({ v, send, offline, pending }: WorkspaceProps) {
  const [tab, setTab] = useState<'status' | 'needs' | 'handoff'>('status')
  const [exceptionReason, setExceptionReason] = useState<string>(EXCEPTION_REASONS[0])
  const [needs, setNeeds] = useState<Needs>(v.needs ?? ['slot', 'team'])
  const [preset, setPreset] = useState<PresetId | undefined>(v.preset)
  const [search, setSearch] = useState('')
  const [dirty, setDirty] = useState(false)
  const [handoffChecks, setHandoffChecks] = useState<Record<string, boolean>>({})
  const [handoffNote, setHandoffNote] = useState('')

  const handoffStorageKey = `aw-handoff-local:${v.caseId}:${v.epoch ?? '0'}`

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(handoffStorageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          checks?: Record<string, boolean>
          note?: string
        }
        setHandoffChecks(parsed.checks && typeof parsed.checks === 'object' ? parsed.checks : {})
        setHandoffNote(typeof parsed.note === 'string' ? parsed.note : '')
      } else {
        setHandoffChecks({})
        setHandoffNote('')
      }
    } catch {
      setHandoffChecks({})
      setHandoffNote('')
    }
  }, [handoffStorageKey])

  const persistHandoffLocal = (checks: Record<string, boolean>, note: string) => {
    try {
      window.sessionStorage.setItem(handoffStorageKey, JSON.stringify({ checks, note }))
    } catch {
      // ignore sessionStorage quota / privacy errors
    }
  }

  const toggleHandoffCheck = (code: Resource) => {
    setHandoffChecks((prev) => {
      const next = { ...prev, [code]: !prev[code] }
      persistHandoffLocal(next, handoffNote)
      return next
    })
  }

  const updateHandoffNote = (nextNote: string) => {
    setHandoffNote(nextNote)
    persistHandoffLocal(handoffChecks, nextNote)
  }

  // Keep draft needs in sync with server updates when user is not mid-edit
  const serverNeedsKey = (v.needs ?? []).join(',')
  useEffect(() => {
    if (!dirty) {
      setNeeds(v.needs ?? ['slot', 'team'])
      setPreset(v.preset)
    }
  }, [v.version, serverNeedsKey, v.preset, dirty])

  const w = v.decision?.window
  const confirmed = w?.coverage === 'COVERED' || w?.coverage === 'TIGHT'
  const nextNodes = computeNextNodes(v)
  const onRouteNext = v.route?.path[1] ?? null

  const groupedResources = useMemo(() => {
    const q = search.trim().toLowerCase()
    return RESOURCE_GROUPS.map((group) => {
      const items = (Object.entries(RESOURCE_META) as [Resource, (typeof RESOURCE_META)[Resource]][])
        .filter(([code, meta]) => {
          if (meta.group !== group) return false
          if (!q) return true
          return (
            code.toLowerCase().includes(q) ||
            meta.label.toLowerCase().includes(q) ||
            meta.short.toLowerCase().includes(q) ||
            meta.aliases.some((a) => a.toLowerCase().includes(q))
          )
        })
      return { group, items }
    }).filter((g) => g.items.length > 0)
  }, [search])

  const toggleNeed = (code: Resource) => {
    setDirty(true)
    setPreset(undefined)
    setNeeds((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]))
  }

  const applyPreset = (id: PresetId) => {
    setDirty(true)
    setPreset(id)
    setNeeds([...PRESETS[id].needs])
  }

  const hasChanges = needs.join(',') !== serverNeedsKey

  return (
    <div className="ia-crew-shell aw-mw-crew">
      <style>{`
        .aw-mw-crew {
          min-width: 0;
        }
        .aw-mw-crew-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
        }
        .aw-mw-crew-actions button {
          min-height: 40px;
          padding: 8px 16px;
        }
        .aw-mw-group {
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          background: #fafbf9;
        }
        .aw-mw-group h3 {
          font-size: 13px;
          color: var(--forest);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .aw-mw-group-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
          gap: 6px;
        }
        .aw-mw-res-tile {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 7px 9px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface);
          cursor: pointer;
          font-size: 13px;
        }
        .aw-mw-res-tile.is-checked {
          border-color: var(--approved);
          background: #eef7f2;
          font-weight: 600;
        }
        .aw-mw-res-tile input {
          min-height: auto;
          padding: 0;
        }
        .aw-mw-groups-wrap {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .aw-mw-presets {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .aw-mw-handoff-btn {
          min-height: 44px;
          padding: 10px 18px;
          align-self: flex-start;
        }
        .aw-mw-hf-card {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .aw-mw-hf-hero {
          border-radius: 12px;
          padding: 16px 18px;
          border: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .aw-mw-hf-hero.is-clean {
          background: linear-gradient(135deg, #ecf8f2 0%, #f6fbf8 100%);
          border-color: #b7dec8;
          color: #0e4f37;
        }
        .aw-mw-hf-hero.is-exception {
          background: linear-gradient(135deg, #fef6e6 0%, #fffaf0 100%);
          border-color: #e6c687;
          color: #6b450b;
        }
        .aw-mw-hf-hero-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .aw-mw-hf-hero h3 {
          margin: 0;
          font-size: 18px;
          line-height: 1.25;
          letter-spacing: -0.01em;
        }
        .aw-mw-hf-meta {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px 14px;
          font-size: 13px;
          opacity: 0.92;
        }
        .aw-mw-hf-meta-item {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
        }
        .aw-mw-hf-stamp {
          background: #fdf4e3;
          border: 1px solid #e6c687;
          border-left: 4px solid #c27d12;
          border-radius: 10px;
          padding: 12px 14px;
          color: #5c3a06;
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: 13.5px;
          line-height: 1.4;
        }
        .aw-mw-hf-stamp-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 6px 14px;
          font-size: 12px;
          color: #7a5216;
        }
        .aw-mw-hf-section {
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 12px 14px;
          background: #fafbf9;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .aw-mw-hf-section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }
        .aw-mw-hf-section-head h3 {
          margin: 0;
          font-size: 14px;
          color: var(--forest);
        }
        .aw-mw-hf-checklist {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 8px;
        }
        .aw-mw-hf-check {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 11px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface);
          cursor: pointer;
          font-size: 13px;
          transition: border-color 120ms ease, background 120ms ease;
        }
        .aw-mw-hf-check.is-done {
          border-color: var(--approved);
          background: #eef7f2;
        }
        .aw-mw-hf-check input {
          min-height: auto;
          padding: 0;
          width: 16px;
          height: 16px;
          flex: 0 0 auto;
        }
        .aw-mw-hf-check-copy {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .aw-mw-hf-check-copy small {
          color: var(--muted);
          font-size: 11px;
        }
        .aw-mw-hf-note {
          width: 100%;
          min-height: 76px;
          resize: vertical;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface);
          font-family: inherit;
          font-size: 13.5px;
          line-height: 1.4;
          color: var(--ink, #1b2826);
        }
        .aw-mw-hf-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
          padding-top: 4px;
        }
        .aw-mw-hf-actions a {
          min-height: 38px;
          padding: 8px 14px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
      `}</style>

      <header className="ia-crew-head">
        <div style={{ minWidth: 0 }}>
          <small>Clinical crew · {v.caseId.toUpperCase()}</small>
          <h1>{v.destination ? nodes[v.destination]?.label ?? v.destination : 'No destination'}</h1>
        </div>
        <div className="ia-crew-tabs" role="tablist" aria-label="Crew workspace sections">
          <span className="ia-chip ia-chip-neutral">v{v.version}</span>
          {(['status', 'needs', 'handoff'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? 'is-active' : ''}
              onClick={() => setTab(t)}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
          <a className="ia-btn-sm" href="/#seats">
            Roles
          </a>
        </div>
      </header>

      {tab === 'status' && (
        <div className="ia-crew-body">
          <WindowBar
            now={v.now}
            destination={v.destination}
            journey={v.journey}
            alert={v.alert}
            windowState={w}
            earliest={v.eta?.[0]}
            latest={v.eta?.[1]}
          />
          <div className="ia-crew-trio">
            <div className="ia-card">
              <small className="ia-muted">Journey</small>
              <strong>{JOURNEY_LABELS[v.journey] ?? v.journey}</strong>
            </div>
            <div className="ia-card">
              <small className="ia-muted">Position</small>
              <strong>{placeLabel(v.position)}</strong>
            </div>
            <div className="ia-card">
              <small className="ia-muted">Network</small>
              <strong className={offline ? 'ia-text-bad' : ''}>
                {offline ? 'Disconnected' : 'Connected'}
              </strong>
              {pending > 0 && (
                <span className="ia-chip ia-chip-warn" style={{ alignSelf: 'flex-start' }}>
                  Pending updates · {pending}
                </span>
              )}
            </div>
          </div>

          <div className="aw-mw-crew-actions">
            {v.journey !== 'arrived' && !isClosed(v) && (
              <button
                type="button"
                className="ia-btn-secondary"
                disabled={v.journey !== 'enroute' || !v.destination}
                onClick={() => send({ type: 'arrive' })}
              >
                Arrive
              </button>
            )}
            {v.journey === 'arrived' && (
              <button
                type="button"
                className="ia-btn-primary"
                onClick={() =>
                  send({
                    type: 'handoff',
                    ...(!confirmed ? { reason: exceptionReason } : {}),
                  })
                }
              >
                Handoff
              </button>
            )}
            {v.needs && v.needs.length > 0 && (
              <span className="ia-muted">
                Selected: {v.needs.map(resourceShort).join(' · ')}
              </span>
            )}
          </div>

          <RouteMap v={v} />
        </div>
      )}

      {tab === 'needs' && (
        <div className="ia-crew-body ia-card">
          <div className="ia-pane-head" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2>Clinical requirements</h2>
              <p className="ia-muted">
                Trained crew selection only — never auto-diagnosis. Changes trigger a fresh review.
              </p>
            </div>
            <span className="ia-chip ia-chip-tier">{needs.length} selected</span>
          </div>

          <div className="aw-mw-presets" role="group" aria-label="Clinical presets">
            {PRESET_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={'ia-btn-sm' + (preset === id ? ' is-active' : '')}
                title={PRESETS[id].summary}
                onClick={() => applyPreset(id)}
              >
                {PRESETS[id].label}
              </button>
            ))}
          </div>

          <input
            aria-label="Filter clinical resources"
            placeholder="Filter by team, imaging, equipment, or alias (e.g. CT, cardiac, O2)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="aw-mw-groups-wrap">
            {groupedResources.map(({ group, items }) => {
              const selectedInGroup = items.filter(([code]) => needs.includes(code)).length
              return (
                <section key={group} className="aw-mw-group" aria-label={group}>
                  <h3>
                    <span>{group}</span>
                    {selectedInGroup > 0 && (
                      <span className="ia-chip ia-chip-ok">{selectedInGroup} selected</span>
                    )}
                  </h3>
                  <div className="aw-mw-group-grid">
                    {items.map(([code, meta]) => {
                      const checked = needs.includes(code)
                      return (
                        <label
                          key={code}
                          className={'aw-mw-res-tile' + (checked ? ' is-checked' : '')}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleNeed(code)}
                          />
                          <span>{meta.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>

          <div className="aw-mw-crew-actions">
            <button
              type="button"
              className="ia-btn-primary"
              disabled={isClosed(v) || !needs.length || !hasChanges}
              onClick={() => {
                setDirty(false)
                send({ type: 'needs', needs, ...(preset ? { preset } : {}) })
              }}
            >
              Update requirements
            </button>
            {dirty && (
              <button
                type="button"
                className="ia-btn-secondary"
                onClick={() => {
                  setDirty(false)
                  setNeeds(v.needs ?? ['slot', 'team'])
                  setPreset(v.preset)
                }}
              >
                Reset edits
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'handoff' && (
        <div className="ia-crew-body ia-card">
          <h2>Arrival &amp; care-first handoff</h2>
          <p className="ia-muted">
            Digital acceptance never blocks clinical handoff. If desk acceptance is missing, expired,
            or unconfirmed, handoff still records with an audited exception flag for dispatch review.
          </p>

          {v.journey !== 'arrived' && !isClosed(v) && (
            <div className="aw-mw-crew-actions">
              {nextNodes.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n === onRouteNext ? 'ia-btn-primary' : 'ia-btn-secondary'}
                  onClick={() => send({ type: 'position', position: n })}
                >
                  Report at {placeLabel(n)}
                </button>
              ))}
              <button
                type="button"
                className="ia-btn-secondary"
                disabled={v.journey !== 'enroute' || !v.destination}
                onClick={() => send({ type: 'arrive' })}
              >
                Arrive
              </button>
            </div>
          )}

          {!confirmed && v.journey === 'arrived' && (
            <div className="ia-banner-warn" role="status">
              <strong>Audit flag notice: no active desk acceptance.</strong> Care-first handoff
              remains enabled and will record an exception for dispatch review.
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                Exception reason
                <select
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                >
                  {EXCEPTION_REASONS.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {v.journey !== 'handoff' && v.journey !== 'cancelled' && (
            <button
              type="button"
              className="ia-btn-primary aw-mw-handoff-btn"
              disabled={v.journey !== 'arrived'}
              onClick={() =>
                send({
                  type: 'handoff',
                  ...(!confirmed ? { reason: exceptionReason } : {}),
                })
              }
            >
              Handoff
            </button>
          )}

          {(v.journey === 'handoff' || v.handoffException) && (
            <div className="aw-mw-hf-card">
              {/* Status Hero Strip */}
              <div
                className={
                  'aw-mw-hf-hero ' + (v.handoffException ? 'is-exception' : 'is-clean')
                }
                role="status"
              >
                <div className="aw-mw-hf-hero-top">
                  <h3>
                    {v.handoffException
                      ? '▲ Care-first handoff recorded · Review required'
                      : '✓ Handoff recorded'}
                  </h3>
                  <span className="ia-chip ia-chip-neutral">v{v.version}</span>
                </div>
                <div className="aw-mw-hf-meta">
                  <span className="aw-mw-hf-meta-item">
                    <strong>Destination:</strong> {placeLabel(v.destination)}
                  </span>
                  <span className="aw-mw-hf-meta-item">
                    <strong>Case:</strong> {v.caseId.toUpperCase()}
                  </span>
                  <span className="aw-mw-hf-meta-item">
                    <strong>Recorded:</strong> {time(v.handoffException?.at ?? v.updatedAt)} IST
                  </span>
                </div>
              </div>

              {/* Audited Exception Stamp */}
              {v.handoffException && (
                <div className="aw-mw-hf-stamp" role="alert">
                  <div>
                    <strong>Audited exception recorded:</strong>{' '}
                    {humanizeHandoffReason(v.handoffException.reason)} at{' '}
                    {time(v.handoffException.at)} IST
                    {v.handoffException.reviewRequired && ' · Dispatch review required'}
                  </div>
                  <div className="aw-mw-hf-stamp-meta">
                    <span>
                      <strong>Actor:</strong>{' '}
                      {v.handoffException.actor[0].toUpperCase() +
                        v.handoffException.actor.slice(1)}
                    </span>
                    <span>
                      <em>
                        Digital acceptance never delayed patient care · Flagged for dispatch review
                      </em>
                    </span>
                  </div>
                </div>
              )}

              {/* Clinical Requirements Handed Over Checklist */}
              <section
                className="aw-mw-hf-section"
                aria-label="Clinical requirements handed over checklist"
              >
                <div className="aw-mw-hf-section-head">
                  <h3>Clinical requirements handed over</h3>
                  <span className="ia-chip ia-chip-neutral">
                    Local crew checklist (this tablet only)
                  </span>
                </div>
                {v.needs && v.needs.length > 0 ? (
                  <>
                    <div className="aw-mw-hf-checklist">
                      {v.needs.map((code) => {
                        const done = Boolean(handoffChecks[code])
                        return (
                          <label
                            key={code}
                            className={'aw-mw-hf-check' + (done ? ' is-done' : '')}
                          >
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => toggleHandoffCheck(code)}
                            />
                            <span className="aw-mw-hf-check-copy">
                              <strong>{resourceLabel(code)}</strong>
                              <small>
                                {resourceShort(code)} ·{' '}
                                {done ? 'Receiving team confirmed' : 'Tap to confirm handover'}
                              </small>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                    <span className="ia-muted" style={{ fontSize: 12 }}>
                      {v.needs.filter((c) => handoffChecks[c]).length} / {v.needs.length}{' '}
                      requirements checked off locally on this tablet.
                    </span>
                  </>
                ) : (
                  <p className="ia-muted" style={{ margin: 0 }}>
                    No specific clinical requirements listed for this transfer.
                  </p>
                )}
              </section>

              {/* Local Handoff Note & Verbal Order */}
              <section className="aw-mw-hf-section" aria-label="Local handoff note">
                <div className="aw-mw-hf-section-head">
                  <h3>Handoff note &amp; verbal order</h3>
                  <span className="ia-muted" style={{ fontSize: 12 }}>
                    Optional · Saved locally on this tablet only
                  </span>
                </div>
                <textarea
                  className="aw-mw-hf-note"
                  placeholder="Record receiving clinician name, verbal order, or bedside caveat (stays on this tablet)…"
                  value={handoffNote}
                  onChange={(e) => updateHandoffNote(e.target.value)}
                  maxLength={500}
                />
              </section>

              {/* Next actions row */}
              <div className="aw-mw-hf-actions">
                <a className="ia-btn-primary" href={`/?role=dispatch&caseId=${v.caseId}`}>
                  Open Dispatch Review
                </a>
                <a
                  className="ia-btn-secondary"
                  href={`/?role=desk&facility=${v.destination ?? 'B'}&caseId=${v.caseId}`}
                >
                  Open Hospital Desk
                </a>
                <a className="ia-btn-sm" href="/#seats">
                  Switch Role
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
