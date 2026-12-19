'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Navigation,
  PhoneCall,
  Search,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { codes, type Needs, type Resource } from '../src/domain.ts'
import type { PendingReport } from '../src/offline.ts'
import { edges, nodes } from '../src/roads.ts'
import type { View } from '../src/view.ts'
import { RESOURCE_GROUPS, RESOURCE_META } from './resources'
import { RouteMap } from './RouteMap'
import type { Send } from './shared'
import { ActionBar, ConflictNotice, Metric, Status, time, windowTone } from './ui'

const JOURNEY_LABELS: Record<View['journey'], string> = {
  open: 'Awaiting dispatch',
  enroute: 'En route',
  arrived: 'Arrived at hospital',
  handoff: 'Handoff complete',
  cancelled: 'Cancelled',
}

function isConflictReport(item: PendingReport): boolean {
  return (
    item.stale ||
    item.serverVersion != null ||
    item.reason === 'VERSION_CONFLICT' ||
    item.reason === 'EPOCH_CONFLICT'
  )
}

function OfflineInspector({
  offline,
  synced,
  recovery,
  pendingReports,
  cachedDestination,
  cachedPosition,
  version,
  compact,
}: {
  offline: boolean
  synced: number
  recovery?: string
  pendingReports: PendingReport[]
  cachedDestination: string | null
  cachedPosition?: string
  version: number
  compact?: boolean
}) {
  const syncAgeMin = synced > 0 ? Math.max(0, Math.floor((Date.now() - synced) / 60000)) : null
  const hasConflict = pendingReports.some(isConflictReport)
  const hasNetworkPending = pendingReports.some(
    (item) => !isConflictReport(item) && item.reason === 'NETWORK_UNAVAILABLE',
  )
  if (!offline && !recovery && !pendingReports.length && !synced) return null

  return (
    <section
      className="panel offline-inspector"
      aria-label="Connectivity and offline queue"
      style={{
        borderColor: offline || hasConflict ? '#fca5a5' : pendingReports.length ? '#fcd34d' : undefined,
        background: offline || hasConflict ? '#fef2f2' : undefined,
      }}
    >
      <div className="line" style={{ alignItems: 'center' }}>
        <div className="row" style={{ gap: 8 }}>
          {offline ? (
            <WifiOff size={15} aria-hidden="true" color="#b91c1c" />
          ) : (
            <Wifi size={15} aria-hidden="true" color="#0f766e" />
          )}
          <Status
            tone={offline ? 'bad' : hasConflict ? 'bad' : pendingReports.length ? 'warn' : 'ok'}
            label={
              offline
                ? 'Offline · Read-only cache'
                : hasConflict
                  ? 'Queue conflict · Review required'
                  : pendingReports.length
                    ? hasNetworkPending
                      ? `Retry pending (${pendingReports.length})`
                      : `Syncing FIFO queue (${pendingReports.length})`
                    : 'Connected'
            }
          />
          {pendingReports.length > 0 && (
            <Status
              tone={hasConflict ? 'bad' : 'warn'}
              label={`FIFO queue: ${pendingReports.length}`}
            />
          )}
        </div>
        <span className="subtext">
          {synced > 0 ? `Synced ${time(synced)} IST (${syncAgeMin}m ago)` : 'Not synced yet'}
        </span>
      </div>

      {!compact && (offline || pendingReports.length > 0) && (
        <p className="subtext" style={{ overflowWrap: 'anywhere' }}>
          Cached assignment:{' '}
          <strong>
            {cachedDestination
              ? nodes[cachedDestination]?.label ?? `Hospital ${cachedDestination}`
              : 'Pending approval'}
          </strong>{' '}
          · Checkpoint:{' '}
          <strong>{nodes[cachedPosition ?? '']?.label ?? cachedPosition ?? '—'}</strong> ·{' '}
          <code>v{version}</code>
        </p>
      )}

      {recovery && (
        <p className="bad" role="status" style={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>
          {recovery}
        </p>
      )}

      {pendingReports.length > 0 && (
        <div className="pending-queue">
          <h3>Pending FIFO updates · {pendingReports.length}</h3>
          <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
            {pendingReports.map((item, idx) => {
              const isStaleOrConflict = isConflictReport(item)
              const isNetworkRetry = !isStaleOrConflict && item.reason === 'NETWORK_UNAVAILABLE'
              return (
                <li key={item.key} style={{ marginBottom: 4, overflowWrap: 'anywhere' }}>
                  <span>
                    #{idx + 1} <strong>{item.commandType}</strong>
                    {item.checkpoint
                      ? ` at ${nodes[item.checkpoint]?.label ?? item.checkpoint}`
                      : ''}{' '}
                    · expected <code>v{item.expectedVersion}</code>
                    {item.serverVersion != null && (
                      <>
                        {' '}
                        vs server <code>v{item.serverVersion}</code>
                      </>
                    )}
                  </span>
                  {isStaleOrConflict ? (
                    <>
                      {' '}
                      <Status tone="bad" label={item.stale ? 'Stale' : 'Conflict'} />
                      {item.reason && <span className="bad"> · {item.reason}</span>}
                    </>
                  ) : isNetworkRetry ? (
                    <>
                      {' '}
                      <Status tone="warn" label="Queued (Offline)" />
                      <span className="subtext"> · Retry pending</span>
                    </>
                  ) : item.reason ? (
                    <>
                      {' '}
                      <Status tone="warn" label="Retry pending" />
                      <span className="subtext"> · {item.reason}</span>
                    </>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <p className="subtext">
            Reports stay queued in order until a matching server receipt is confirmed. Never
            silently discarded—contact dispatch on version or epoch conflicts.
          </p>
        </div>
      )}
    </section>
  )
}

function CrewNeedsEditor({
  v,
  send,
  offline,
  writeError,
}: {
  v: View
  send: Send
  offline: boolean
  writeError?: string
}) {
  const current = v.needs ?? []
  const [expanded, setExpanded] = useState(false)
  const [needs, setNeeds] = useState<Needs>(current)
  const [search, setSearch] = useState('')
  const [lastSyncedNeeds, setLastSyncedNeeds] = useState<Needs>(current)

  // Keep draft synced when server state updates and user has no local edits
  if (
    current.length !== lastSyncedNeeds.length ||
    current.some((r, i) => r !== lastSyncedNeeds[i])
  ) {
    const hadLocalDiff =
      needs.length !== lastSyncedNeeds.length ||
      needs.some((r) => !lastSyncedNeeds.includes(r))
    setLastSyncedNeeds(current)
    if (!hadLocalDiff) {
      setNeeds(current)
    }
  }

  const added = needs.filter((r) => !current.includes(r))
  const removed = current.filter((r) => !needs.includes(r))
  const changed = added.length > 0 || removed.length > 0
  const windowStatus = v.decision?.window.status
  const liveAcceptance = windowStatus === 'confirmed' || windowStatus === 'reconfirm'

  const query = search.trim().toLowerCase()
  const matches = (r: Resource) => {
    if (!query) return true
    const meta = RESOURCE_META[r]
    return (
      r.toLowerCase().includes(query) ||
      meta.label.toLowerCase().includes(query) ||
      meta.aliases.some((a) => a.toLowerCase().includes(query))
    )
  }
  const hasMatches = codes.some(matches)

  return (
    <section className="panel" aria-label="Clinical resource requirements">
      <div className="line" style={{ alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <h2>Clinical requirements ({current.length})</h2>
          <p className="subtext">
            Trained crew selection only—no automated diagnosis or treatment advice.
          </p>
        </div>
        <button
          type="button"
          className="btn-touch"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          style={{ flexShrink: 0 }}
        >
          {expanded ? (
            <>
              <ChevronUp size={16} aria-hidden="true" />
              <span>Hide 20-code editor</span>
            </>
          ) : (
            <>
              <ChevronDown size={16} aria-hidden="true" />
              <span>Edit requirements</span>
            </>
          )}
        </button>
      </div>

      <div
        aria-label="Selected requirements summary"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
      >
        {current.length === 0 ? (
          <span className="subtext">No requirements selected yet.</span>
        ) : (
          current.map((r) => (
            <span
              key={r}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 8px',
                borderRadius: 6,
                background: 'var(--inset-2)',
                border: '1px solid var(--border)',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              <span>{RESOURCE_META[r]?.label ?? r}</span>
              <code style={{ fontSize: 11 }}>{r}</code>
            </span>
          ))
        )}
      </div>

      {expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
          <ConflictNotice writeError={writeError} />

          {liveAcceptance && (
            <p className="warning-banner" role="status">
              <strong>Supersession notice:</strong> Live hospital acceptance is active ({windowStatus}
              ). Saving changes will supersede the current acceptance and trigger a fresh review.
            </p>
          )}

          <div style={{ position: 'relative', width: '100%' }}>
            <Search
              size={15}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              aria-label="Search 20 resource codes"
              placeholder="Search 20 codes (e.g. icu, trauma, oxygen)…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '100%', minHeight: 44, paddingLeft: 32 }}
            />
          </div>

          {!hasMatches ? (
            <p className="subtext">No matching resource codes for “{search}”.</p>
          ) : (
            <div className="resource-groups" style={{ gridTemplateColumns: '1fr' }}>
              {RESOURCE_GROUPS.map((group) => {
                const items = codes.filter((r) => RESOURCE_META[r].group === group && matches(r))
                if (!items.length) return null
                return (
                  <div key={group} className="resource-group">
                    <h3>{group}</h3>
                    <div className="checks">
                      {items.map((r) => {
                        const checked = needs.includes(r)
                        return (
                          <label
                            key={r}
                            style={{
                              minHeight: 44,
                              padding: '6px 8px',
                              borderRadius: 6,
                              background: checked ? '#f0fdfa' : 'transparent',
                              border: checked ? '1px solid #99f6e4' : '1px solid transparent',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNeeds(
                                  checked ? needs.filter((x) => x !== r) : [...needs, r],
                                )
                              }
                              style={{ width: 18, height: 18, flexShrink: 0 }}
                            />
                            <span style={{ overflowWrap: 'anywhere' }}>
                              {RESOURCE_META[r].label}{' '}
                              <small className="code">({r})</small>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {changed && (
            <div className="needs-diff" aria-label="Pending requirement changes">
              {added.length > 0 && (
                <p>
                  <strong>Adding:</strong>{' '}
                  {added.map((r) => `${RESOURCE_META[r].label} (${r})`).join(', ')}
                </p>
              )}
              {removed.length > 0 && (
                <p>
                  <strong>Removing:</strong>{' '}
                  {removed.map((r) => `${RESOURCE_META[r].label} (${r})`).join(', ')}
                </p>
              )}
            </div>
          )}

          <ActionBar>
            <button
              type="button"
              className="btn-primary btn-touch"
              disabled={!needs.length || !changed || offline}
              onClick={() => {
                send({ type: 'needs', needs })
                setExpanded(false)
              }}
            >
              Save requirements
            </button>
            {changed && (
              <button
                type="button"
                className="btn-ghost btn-touch"
                onClick={() => setNeeds(current)}
              >
                Reset selection
              </button>
            )}
          </ActionBar>
          {offline && (
            <p className="subtext">
              Requirement updates require connectivity so dispatch and receiving desks can review.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

export function MobileWorkspaces({
  v,
  send,
  offline,
  synced,
  recovery,
  pendingReports,
  writeError,
}: {
  v: View
  send: Send
  offline: boolean
  synced: number
  recovery?: string
  pendingReports: PendingReport[]
  writeError?: string
}) {
  const [escalationRequested, setEscalationRequested] = useState(false)

  const isDriver = v.role === 'driver'
  const closed = ['cancelled', 'handoff'].includes(v.journey)
  const nextNodes = Array.from(
    new Set(
      edges
        .filter((e) => e.from === v.position && !v.roads?.closed.includes(e.id))
        .map((e) => e.to),
    ),
  )
  const etaRange = v.eta?.length === 2 ? `${time(v.eta[0])}–${time(v.eta[1])}` : 'No route'
  const nextEdge = v.route?.edges[0] ? edges.find((e) => e.id === v.route?.edges[0]) : undefined
  const closedRoads = edges.filter((e) => v.roads?.closed.includes(e.id))
  const windowInfo = v.decision?.window
  const windowStatus = windowInfo?.status
  const marginText =
    windowInfo?.margin == null
      ? null
      : `${windowInfo.margin > 0 ? '+' : windowInfo.margin < 0 ? '−' : ''}${Math.abs(windowInfo.margin)}m`

  const routeMapProps = {
    v,
    offline,
    synced,
    ...(isDriver ? { mode: 'driver' as const, fullHeight: true } : {}),
  } as Parameters<typeof RouteMap>[0]

  // Driver View: navigation-focused, zero clinical requirements, ranking, or audit fields
  if (isDriver) {
    return (
      <div
        className="mobile-wrap"
        style={{ maxWidth: 640, width: '100%', marginInline: 'auto', minWidth: 0 }}
      >
        <ConflictNotice writeError={writeError} />

        <section
          className="panel"
          aria-label="Driver destination and navigation status"
          style={{
            borderColor: '#0f766e',
            borderWidth: 1.5,
            background: '#ffffff',
          }}
        >
          <div className="line" style={{ alignItems: 'center' }}>
            <div className="row" style={{ gap: 6 }}>
              <Navigation size={16} aria-hidden="true" color="#0f766e" />
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: '#0f766e',
                }}
              >
                Simulated corridor — not live GPS navigation
              </span>
            </div>
            <Status
              tone={offline ? 'bad' : pendingReports.length ? 'warn' : 'ok'}
              label={
                offline
                  ? 'Offline'
                  : pendingReports.length
                    ? `Queued (${pendingReports.length})`
                    : 'Online'
              }
            />
          </div>

          <div className="mobile-metrics">
            <Metric
              label="Approved destination"
              size="lg"
              value={
                v.destination
                  ? nodes[v.destination]?.label ?? `Hospital ${v.destination}`
                  : 'Awaiting approval'
              }
              sub={`Journey: ${JOURNEY_LABELS[v.journey]}`}
            />
            <Metric
              label="ETA (IST)"
              size="lg"
              value={etaRange}
              sub={`Checkpoint: ${nodes[v.position ?? '']?.label ?? v.position ?? '—'}`}
            />
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: '#0369a1', marginBottom: 2 }}>
              Next simulated route segment
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0c4a6e' }}>
              {nextEdge
                ? `${nextEdge.label} · ${nodes[nextEdge.from]?.label ?? nextEdge.from} → ${nodes[nextEdge.to]?.label ?? nextEdge.to} (${nextEdge.low}–${nextEdge.high} min)`
                : v.route
                  ? 'Destination checkpoint reached'
                  : 'No active corridor route'}
            </div>
          </div>

          {(closedRoads.length > 0 || v.roads?.peak || v.warning) && (
            <div
              className="warning-banner"
              role="status"
              style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
            >
              {closedRoads.length > 0 && (
                <div>
                  <strong>Road closure / flood hazard:</strong>{' '}
                  {closedRoads.map((e) => e.label).join(', ')}
                </div>
              )}
              {v.roads?.peak && (
                <div>
                  <strong>Traffic notice:</strong> Peak corridor congestion active (1.5× travel
                  time).
                </div>
              )}
              {v.warning && (
                <div>
                  <strong>Route / dispatch notice:</strong> {v.warning}
                </div>
              )}
            </div>
          )}
        </section>

        <div style={{ minHeight: 340, display: 'flex', flexDirection: 'column' }}>
          <RouteMap {...routeMapProps} />
        </div>

        <OfflineInspector
          offline={offline}
          synced={synced}
          recovery={recovery}
          pendingReports={pendingReports}
          cachedDestination={v.destination}
          cachedPosition={v.position}
          version={v.version}
          compact
        />

        <section className="panel mobile-controls" aria-label="Stationary driver actions">
          <div className="line" style={{ alignItems: 'center' }}>
            <h2>Checkpoint & arrival</h2>
            <span className="subtext">Operate only when stationary</span>
          </div>
          <p className="subtext">
            Reports queue in IndexedDB FIFO order if signal drops. Never interact while driving.
          </p>

          {!closed ? (
            <ActionBar>
              {nextNodes.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="btn-touch"
                  style={{ minHeight: 48, flex: '1 1 180px' }}
                  onClick={() => send({ type: 'position', position: n })}
                >
                  {`Report at ${nodes[n]?.label ?? n} (${n})`}
                </button>
              ))}
              {v.destination && v.journey === 'enroute' && (
                <button
                  type="button"
                  className="btn-primary btn-touch"
                  style={{ minHeight: 48, flex: '1 1 160px' }}
                  onClick={() => send({ type: 'arrive' })}
                >
                  Arrive at {nodes[v.destination]?.label ?? v.destination}
                </button>
              )}
            </ActionBar>
          ) : (
            <p className="subtext">Transfer is {v.journey}. No further movement actions needed.</p>
          )}
        </section>
      </div>
    )
  }

  // Clinical Crew View: mobile-first (<=640px centered), assignment & destination first,
  // hospital response & ETA next, collapsible 20-code editor, contextual actions & escalation
  const needsEscalation =
    !closed &&
    (Boolean(v.warning) ||
      (v.journey === 'arrived' && windowStatus !== 'confirmed') ||
      ['reconfirm', 'declined', 'withdrawn', 'expired', 'no_route', 'unverified'].includes(
        windowStatus ?? '',
      ))

  return (
    <div
      className="mobile-wrap"
      style={{ maxWidth: 600, width: '100%', marginInline: 'auto', minWidth: 0 }}
    >
      <ConflictNotice writeError={writeError} />

      <OfflineInspector
        offline={offline}
        synced={synced}
        recovery={recovery}
        pendingReports={pendingReports}
        cachedDestination={v.destination}
        cachedPosition={v.position}
        version={v.version}
      />

      {/* 1. Assignment details & approved destination first */}
      <section className="panel mobile-summary" aria-label="Assignment and destination">
        <div className="line" style={{ alignItems: 'center' }}>
          <h2>Assignment & destination</h2>
          <Status
            tone={v.journey === 'handoff' ? 'ok' : v.journey === 'cancelled' ? 'bad' : 'info'}
            label={JOURNEY_LABELS[v.journey]}
          />
        </div>
        <div className="mobile-metrics">
          <Metric
            label="Approved destination"
            size="lg"
            value={
              v.destination
                ? nodes[v.destination]?.label ?? `Hospital ${v.destination}`
                : 'Awaiting approval'
            }
            sub={`Case ${v.caseId} · v${v.version}`}
          />
          <Metric
            label="Current checkpoint"
            value={nodes[v.position ?? '']?.label ?? v.position ?? '—'}
            sub={`Reported ${time(v.positionAt)} IST`}
          />
        </div>
      </section>

      {/* 2. Hospital response & ETA next */}
      <section className="panel" aria-label="Hospital response and ETA">
        <div className="line" style={{ alignItems: 'center' }}>
          <h2>Hospital response & ETA</h2>
          {windowStatus && (
            <Status tone={windowTone(windowStatus)} label={windowStatus.replace('_', ' ')} />
          )}
        </div>
        <div className="mobile-metrics">
          <Metric
            label="Estimated arrival (IST)"
            size="lg"
            value={etaRange}
            tone={v.eta?.length === 2 ? 'ok' : 'warn'}
            sub={
              nextEdge
                ? `Next: ${nextEdge.label} (${nextEdge.low}–${nextEdge.high}m)`
                : undefined
            }
          />
          <Metric
            label="Coverage & deadline"
            value={marginText ? `${marginText} margin` : 'Pending'}
            tone={
              windowInfo?.margin == null
                ? 'muted'
                : windowInfo.margin < 0
                  ? 'bad'
                  : windowInfo.margin <= 2
                    ? 'warn'
                    : 'ok'
            }
            sub={
              windowInfo?.deadline
                ? `Commit by ${time(windowInfo.deadline)} IST`
                : 'No active commitment'
            }
          />
        </div>
        {(v.warning || windowInfo?.action) && (
          <p
            className={windowStatus === 'confirmed' ? 'subtext' : 'warning-banner'}
            role="status"
            style={{ overflowWrap: 'anywhere' }}
          >
            <strong>{windowStatus === 'confirmed' ? 'Status:' : 'Attention:'}</strong>{' '}
            {v.warning ?? windowInfo?.action}
          </p>
        )}
      </section>

      {/* 3. Selected clinical requirements summary + collapsible/searchable 20-code editor */}
      <CrewNeedsEditor v={v} send={send} offline={offline} writeError={writeError} />

      {/* 4. Contextual position reporting, arrive, handoff, and escalation actions */}
      <section className="panel mobile-controls" aria-label="Crew movement, handoff, and escalation">
        <div className="line" style={{ alignItems: 'center' }}>
          <h2>Movement, handoff & escalation</h2>
          <span className="subtext">Report only when stationary</span>
        </div>
        <p className="subtext">
          Position and arrival reports queue in IndexedDB FIFO order when offline. Never wait on a
          screen while moving.
        </p>

        {!closed ? (
          <ActionBar>
            {nextNodes.map((n) => (
              <button
                key={n}
                type="button"
                className="btn-touch"
                style={{ flex: '1 1 160px' }}
                onClick={() => send({ type: 'position', position: n })}
              >
                {`Report at ${nodes[n]?.label ?? n} (${n})`}
              </button>
            ))}
            {v.destination && v.journey === 'enroute' && (
              <button
                type="button"
                className="btn-primary btn-touch"
                style={{ flex: '1 1 140px' }}
                onClick={() => send({ type: 'arrive' })}
              >
                Arrive
              </button>
            )}
            {v.journey === 'arrived' && (
              <button
                type="button"
                className="btn-primary btn-touch"
                style={{ flex: '1 1 140px' }}
                disabled={offline || windowStatus !== 'confirmed'}
                onClick={() => send({ type: 'handoff' })}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Complete handoff</span>
              </button>
            )}
          </ActionBar>
        ) : (
          <p className="subtext">
            This case is {v.journey}. No further movement or handoff actions are required.
          </p>
        )}

        {v.journey === 'arrived' && windowStatus !== 'confirmed' && (
          <div className="ui-error" role="alert">
            <strong>Handoff blocked — desk confirmation required</strong>
            <p>
              Receiving desk acceptance is currently <strong>{windowStatus ?? 'unconfirmed'}</strong>.
              Confirm with dispatch or the receiving desk before completing handoff.
            </p>
          </div>
        )}

        {needsEscalation && (
          <div
            style={{
              border: '1px solid #fcd34d',
              background: '#fffbeb',
              borderRadius: 6,
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div className="row" style={{ gap: 6 }}>
              <ShieldAlert size={16} aria-hidden="true" color="#b45309" />
              <strong style={{ fontSize: 13, color: '#92400e' }}>
                Escalation to dispatch recommended
              </strong>
            </div>
            <p className="subtext" style={{ color: '#78350f' }}>
              {v.journey === 'arrived'
                ? 'Crew is at the hospital door without confirmed desk acceptance. Contact dispatch by radio/phone to confirm or reassign.'
                : 'Arrival window or route requires dispatch review. Contact dispatch by voice if urgent.'}
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn-secondary btn-touch"
                onClick={() => setEscalationRequested(true)}
              >
                <PhoneCall size={15} aria-hidden="true" />
                <span>{escalationRequested ? 'Escalation checklist opened' : 'Escalate to dispatch'}</span>
              </button>
            </div>
            {escalationRequested && (
              <div
                style={{
                  fontSize: 12.5,
                  color: '#0f172a',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: '8px 10px',
                }}
              >
                <div>
                  <strong>Voice handover summary:</strong> Case <code>{v.caseId}</code> (
                  <code>v{v.version}</code>) · At{' '}
                  <strong>{nodes[v.position ?? '']?.label ?? v.position ?? '—'}</strong> · Dest{' '}
                  <strong>
                    {v.destination ? nodes[v.destination]?.label ?? v.destination : 'Unassigned'}
                  </strong>{' '}
                  · Window <strong>{windowStatus ?? 'unknown'}</strong>
                </div>
                <div className="subtext" style={{ marginTop: 4 }}>
                  <Clock size={12} aria-hidden="true" style={{ verticalAlign: 'middle' }} /> Sim time{' '}
                  {time(v.now)} IST · Note: Dispatch approves destination changes and
                  reconfirmations.
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 5. Corridor map context */}
      <RouteMap {...routeMapProps} />
    </div>
  )
}
