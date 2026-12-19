'use client'

import { useEffect, useRef, useState, type ComponentType } from 'react'
import { codes, type Audit, type Needs, type Resource } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { nodes } from '../src/roads.ts'
import {
  ActionBar,
  ConflictNotice,
  DataTable,
  DetailDrawer,
  EmptyState,
  Metric,
  SourceAge,
  Status,
  Timeline,
  eta,
  time,
  windowTone,
} from './ui'
import { RouteMap } from './RouteMap'
import { RESOURCE_GROUPS, RESOURCE_META, formatNeeds, resourceLabel } from './resources'
import { roleUrl, type Send } from './shared'

export type OpsSection = 'command' | 'incidents' | 'network' | 'fleet' | 'audit'

const RouteMapView = RouteMap as ComponentType<{
  v: View
  offline?: boolean
  synced?: number
  previewFacility?: string | null
  mode?: 'dispatch' | 'fleet'
  onSelectFacility?: (id: string) => void
}>

const REJECTION_OR_CONFLICT_TYPES = new Set([
  'decline',
  'withdraw',
  'refuse',
  'timeout',
  'expired',
  'cancel',
])

function isConflictOrRejection(entry: Audit): boolean {
  if (REJECTION_OR_CONFLICT_TYPES.has(entry.type)) return true
  const reason = entry.reason.toLowerCase()
  return (
    reason.includes('conflict') ||
    reason.includes('reject') ||
    reason.includes('declin') ||
    reason.includes('withdraw') ||
    reason.includes('refus') ||
    reason.includes('expir') ||
    reason.includes('stale')
  )
}

export function NeedsPanel({
  v,
  send,
  writeError,
}: {
  v: View
  send: Send
  writeError?: string
}) {
  const [needs, setNeeds] = useState<Needs>(v.needs ?? [])
  const [search, setSearch] = useState('')
  const current = v.needs ?? []
  const added = needs.filter((r) => !current.includes(r))
  const removed = current.filter((r) => !needs.includes(r))
  const changed = added.length > 0 || removed.length > 0
  const liveAcceptance = v.alert?.status === 'accepted' || v.alert?.status === 'reconfirm'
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
    <section className="panel">
      <div className="line">
        <div>
          <h2>Required clinical resources</h2>
          <p className="subtext">Trained crew selection only. Changes trigger a fresh review.</p>
        </div>
      </div>
      <ConflictNotice writeError={writeError} />
      {liveAcceptance && (
        <p className="bad">
          Live acceptance active ({v.alert?.status}). Updating requirements will supersede the current
          acceptance and trigger a fresh review.
        </p>
      )}
      <input
        aria-label="Find a clinical resource"
        placeholder="Search clinical teams, beds, or equipment (e.g. ICU, trauma, ventilator)…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!hasMatches ? (
        <p className="subtext">No matching clinical resources.</p>
      ) : (
        <div className="resource-groups">
          {RESOURCE_GROUPS.map((group) => {
            const items = codes.filter((r) => RESOURCE_META[r].group === group && matches(r))
            if (!items.length) return null
            return (
              <div key={group} className="resource-group">
                <h3>{group}</h3>
                <div className="checks">
                  {items.map((r) => (
                    <label key={r}>
                      <input
                        type="checkbox"
                        checked={needs.includes(r)}
                        onChange={() =>
                          setNeeds(needs.includes(r) ? needs.filter((x) => x !== r) : [...needs, r])
                        }
                      />
                      <span>{RESOURCE_META[r].label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {changed && (
        <div className="needs-diff" aria-label="Pending requirement changes">
          <p>
            Current: {formatNeeds(current)} → New: {formatNeeds(needs)}
          </p>
          {added.length > 0 && <p>Added: {formatNeeds(added)}</p>}
          {removed.length > 0 && <p>Removed: {formatNeeds(removed)}</p>}
        </div>
      )}
      <button
        type="button"
        disabled={!needs.length}
        onClick={() => send({ type: 'needs', needs })}
      >
        Update requirements
      </button>
    </section>
  )
}

export function DispatchWorkspace({
  v,
  section,
  onSection,
  send,
  link,
  writeError,
}: {
  v: View
  section: OpsSection
  onSection: (s: OpsSection) => void
  send: Send
  link: string
  writeError?: string
}) {
  const [previewFacility, setPreviewFacility] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<string | null>(null)
  const [newCase, setNewCase] = useState('aw03')
  const [createError, setCreateError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [callNote, setCallNote] = useState('')
  const [callLogs, setCallLogs] = useState<Record<string, { at: number; note: string }[]>>({})

  // Incidents filters
  const [incidentSearch, setIncidentSearch] = useState('')
  const [incidentFilter, setIncidentFilter] = useState<'all' | 'active' | 'closed'>('all')

  // Hospital Network filters & detail drawer
  const [networkSearch, setNetworkSearch] = useState('')
  const [capabilityFilter, setCapabilityFilter] = useState<string>('all')
  const [freshnessFilter, setFreshnessFilter] = useState<'all' | 'fresh' | 'stale'>('all')
  const [eligibilityFilter, setEligibilityFilter] = useState<'all' | 'qualified' | 'excluded'>('all')
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null)
  const [facilityCallDraft, setFacilityCallDraft] = useState('')

  // Audit & Evidence filters
  const [auditSearch, setAuditSearch] = useState('')
  const [auditTypeFilter, setAuditTypeFilter] = useState<string>('all')
  const [auditOnlyConflicts, setAuditOnlyConflicts] = useState(false)

  // Track prior ETA band per case + destination for Timeline ghost band
  const etaTrackerRef = useRef<
    Record<string, { current: [number, number]; previous: [number, number] | null }>
  >({})

  const options = v.decision?.options ?? []
  const targetFacilityId = v.destination ?? v.decision?.best ?? null
  const current = options.find((o) => o.id === targetFacilityId)
  const backup = options.find((o) => o.id === v.decision?.backup)
  const w = v.decision?.window
  const isClosed = ['cancelled', 'handoff'].includes(v.journey)
  const activeSummary = (v.casesSummary ?? []).find((c) => c.id === v.caseId)

  const etaKey = `${v.caseId}:${targetFacilityId ?? 'none'}`
  useEffect(() => {
    if (current?.earliest == null || current?.latest == null) return
    const nextPair: [number, number] = [current.earliest, current.latest]
    const prevEntry = etaTrackerRef.current[etaKey]
    if (!prevEntry) {
      etaTrackerRef.current[etaKey] = { current: nextPair, previous: null }
    } else if (prevEntry.current[0] !== nextPair[0] || prevEntry.current[1] !== nextPair[1]) {
      etaTrackerRef.current[etaKey] = { current: nextPair, previous: prevEntry.current }
    }
  }, [etaKey, current?.earliest, current?.latest])

  const trackedPrevEta = etaTrackerRef.current[etaKey]?.previous ?? null

  const nearestByEta = [...options]
    .filter((o) => o.latest != null)
    .sort((a, b) => (a.latest ?? 9e15) - (b.latest ?? 9e15))[0]

  const primaryAction = (() => {
    if (isClosed) return null
    if (!v.destination && v.decision?.best) {
      const best = v.decision.best
      return (
        <button
          type="button"
          className="btn-primary"
          onClick={() => send({ type: 'approve', facility: best })}
        >
          {`Approve & Pre-Alert (${best})`}
        </button>
      )
    }
    if (
      v.destination &&
      v.alert &&
      ['accepted', 'reconfirm'].includes(v.alert.status) &&
      w?.status === 'reconfirm'
    ) {
      return (
        <>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              send({ type: 'reconfirm', facility: v.destination!, alertId: v.alert!.id })
            }
          >
            Request reconfirmation
          </button>
          {backup && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => send({ type: 'approve', facility: backup.id })}
            >
              {`Switch & Pre-Alert (${backup.id})`}
            </button>
          )}
        </>
      )
    }
    if (
      v.destination &&
      backup &&
      ['declined', 'withdrawn', 'expired', 'refused', 'timeout'].includes(v.alert?.status ?? '')
    ) {
      return (
        <button
          type="button"
          className="btn-primary"
          onClick={() => send({ type: 'approve', facility: backup.id })}
        >
          {`Switch & Pre-Alert (${backup.id})`}
        </button>
      )
    }
    return null
  })()

  const handleCreateCase = () => {
    const trimmed = newCase.trim()
    if (!trimmed) {
      setCreateError('Enter a synthetic case ID (e.g. aw03).')
      return
    }
    setCreateError('')
    send({ type: 'create', caseId: trimmed, version: 0 })
  }

  const logFacilityCall = (facilityId: string) => {
    const note = facilityCallDraft.trim()
    if (!note) return
    setCallLogs((prev) => ({
      ...prev,
      [facilityId]: [{ at: v.now, note }, ...(prev[facilityId] ?? [])],
    }))
    setFacilityCallDraft('')
  }

  const exportSanitizedJson = () => {
    const payload = {
      exportedAtIst: time(v.now),
      syntheticOnly: true,
      caseId: v.caseId,
      journey: v.journey,
      destination: v.destination,
      requirements: (v.needs ?? []).map(resourceLabel),
      claims: (v.claims ?? []).map((c) => ({
        facility: c.facility,
        resource: resourceLabel(c.resource),
        status: c.status,
        untilIst: time(c.until),
      })),
      events: (v.history ?? []).map((h) => ({
        atIst: time(h.at),
        caseId: h.caseId,
        version: h.version,
        role: h.role,
        type: h.type,
        reason: h.reason,
        key: h.key,
      })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `arrival-window-evidence-${v.caseId}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredIncidents = (v.casesSummary ?? []).filter((c) => {
    const closed = c.journey === 'handoff' || c.journey === 'cancelled'
    if (incidentFilter === 'active' && closed) return false
    if (incidentFilter === 'closed' && !closed) return false
    const q = incidentSearch.trim().toLowerCase()
    if (!q) return true
    const needsText = c.needs.map(resourceLabel).join(' ').toLowerCase()
    const checkpoint = (nodes[c.position]?.label ?? c.position).toLowerCase()
    const dest = (c.destination ? nodes[c.destination]?.label ?? c.destination : 'unassigned').toLowerCase()
    return (
      c.id.toLowerCase().includes(q) ||
      c.ambulance.toLowerCase().includes(q) ||
      c.journey.toLowerCase().includes(q) ||
      checkpoint.includes(q) ||
      dest.includes(q) ||
      needsText.includes(q)
    )
  })

  const filteredFacilities = (v.facilities ?? []).filter((fac) => {
    const q = networkSearch.trim().toLowerCase()
    if (q) {
      const capLabels = fac.capabilities.map(resourceLabel).join(' ').toLowerCase()
      if (
        !fac.id.toLowerCase().includes(q) &&
        !fac.name.toLowerCase().includes(q) &&
        !capLabels.includes(q)
      ) {
        return false
      }
    }
    if (capabilityFilter !== 'all' && !fac.capabilities.includes(capabilityFilter as Resource)) {
      return false
    }
    if (freshnessFilter !== 'all') {
      const hasStaleOrUnknown = fac.capabilities.some((cap) => {
        const obs = fac.observations.find((o) => o.resource === cap)
        return !obs || v.now >= obs.freshUntil
      })
      if (freshnessFilter === 'fresh' && hasStaleOrUnknown) return false
      if (freshnessFilter === 'stale' && !hasStaleOrUnknown) return false
    }
    if (eligibilityFilter !== 'all') {
      const opt = options.find((o) => o.id === fac.id)
      const isQualified = opt?.status === 'qualified'
      if (eligibilityFilter === 'qualified' && !isQualified) return false
      if (eligibilityFilter === 'excluded' && isQualified) return false
    }
    return true
  })

  const selectedFacility = (v.facilities ?? []).find((f) => f.id === selectedFacilityId) ?? null
  const selectedFacilityOption = selectedFacility
    ? options.find((o) => o.id === selectedFacility.id) ?? null
    : null

  const auditHistory = [...(v.history ?? [])].sort((a, b) => a.at - b.at || a.version - b.version)
  const auditTypes = Array.from(new Set(auditHistory.map((h) => h.type))).sort()
  const filteredAudit = auditHistory.filter((h) => {
    if (auditTypeFilter !== 'all' && h.type !== auditTypeFilter) return false
    if (auditOnlyConflicts && !isConflictOrRejection(h)) return false
    const q = auditSearch.trim().toLowerCase()
    if (!q) return true
    return (
      h.caseId.toLowerCase().includes(q) ||
      h.role.toLowerCase().includes(q) ||
      h.type.toLowerCase().includes(q) ||
      h.reason.toLowerCase().includes(q) ||
      h.key.toLowerCase().includes(q)
    )
  })

  return (
    <div className="ops-wrap">
      <div className="subnav" role="tablist" aria-label="Operations workspaces">
        {(
          [
            ['command', 'Command centre'],
            ['incidents', `Incidents (${v.casesSummary?.length ?? v.caseIds?.length ?? 1})`],
            ['network', `Hospital network (${v.facilities?.length ?? 0})`],
            ['fleet', `Fleet (${v.casesSummary?.length ?? v.caseIds?.length ?? 1})`],
            ['audit', `Audit & evidence (${v.history?.length ?? 0})`],
          ] as [OpsSection, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={section === key}
            className={`subnav-tab${section === key ? ' is-active' : ''}`}
            onClick={() => onSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'command' && (
        <div className="command-layout">
          <ConflictNotice writeError={writeError} />

          {/* Compact 70-100px Case Summary Strip */}
          <section className="panel summary-strip" aria-label="Active incident summary">
            <div className="summary-metrics">
              <Metric
                label="Case & Unit"
                value={`${v.caseId} · ${activeSummary?.ambulance ?? 'Unit'}`}
                sub={`Checkpoint: ${nodes[v.position ?? '']?.label ?? v.position ?? '—'}`}
              />
              <Metric
                label="Status & Needs"
                value={
                  <Status
                    tone={
                      v.journey === 'handoff'
                        ? 'ok'
                        : v.journey === 'cancelled'
                          ? 'bad'
                          : 'info'
                    }
                    label={v.journey}
                  />
                }
                sub={`Needs: ${formatNeeds(v.needs)}`}
              />
              <Metric
                label={v.destination ? 'Approved destination' : 'Recommended proposal'}
                value={
                  v.destination
                    ? `${v.destination} · ${nodes[v.destination]?.label ?? ''}`
                    : v.decision?.best
                      ? `Proposal: ${v.decision.best}`
                      : 'None qualified'
                }
                sub={
                  v.alert
                    ? `Alert ${v.alert.facility}: ${v.alert.status}`
                    : 'No desk alert sent yet'
                }
              />
              <Metric
                label="ETA & Margin"
                value={current ? eta(current) : '—'}
                tone={w ? windowTone(w.status) : 'muted'}
                sub={
                  w?.margin != null
                    ? `${w.margin < 0 ? '−' : w.margin > 0 ? '+' : ''}${Math.abs(w.margin)} min · ${time(v.now)} IST`
                    : `Updated ${time(v.now)} IST`
                }
              />
            </div>
            <ActionBar>
              {primaryAction}
              {(v.destination || v.decision?.best) && (
                <a
                  className="btn-link"
                  href={roleUrl('desk', v.caseId, v.destination ?? v.decision?.best ?? 'B')}
                >
                  Open Desk {v.destination ?? v.decision?.best}
                </a>
              )}
            </ActionBar>
          </section>

          {/* Main ~60/40 Map-First Split + Integrated Timeline */}
          <div className="command-grid">
            <div className="command-left">
              <RouteMapView
                v={v}
                previewFacility={previewFacility}
                mode="dispatch"
                onSelectFacility={(id) =>
                  setPreviewFacility((prev) => (prev === id ? null : id))
                }
              />
              {w && (
                <>
                  <Timeline
                    now={v.now}
                    current={current}
                    window={w}
                    alert={v.alert}
                    journey={v.journey}
                    previousEta={trackedPrevEta}
                  />
                  <div className="line subtext">
                    <span>
                      Backup destination:{' '}
                      <strong>
                        {backup ? `${backup.id} · ${backup.name} (${eta(backup)})` : 'None qualified'}
                      </strong>
                    </span>
                    {w.deadline != null && (
                      <span>Commitment deadline: {time(w.deadline)} IST</span>
                    )}
                  </div>
                </>
              )}
            </div>

            <section className="panel candidates-panel" aria-label="Hospital comparison">
              <div className="line">
                <div>
                  <h2>Receiving options</h2>
                  <p className="subtext">
                    Click a candidate to preview route; approval is explicit.
                  </p>
                </div>
                {nearestByEta && nearestByEta.id !== (v.destination ?? v.decision?.best) && (
                  <Status
                    tone="warn"
                    label={`Nearest ${nearestByEta.id} excluded`}
                    title={nearestByEta.reasons.join('; ')}
                  />
                )}
              </div>

              {!v.destination && !v.decision?.best && !isClosed && (
                <p className="warning-banner" role="status">
                  No verified option. Call the desk to verify or escalate to dispatch.
                </p>
              )}

              {!options.length ? (
                <EmptyState
                  title="No hospital candidates"
                  detail="No facilities are configured for this corridor."
                />
              ) : (
                <div className="candidate-list options">
                  {options.map((o) => {
                    const isApproved = v.destination === o.id
                    const isBest = v.decision?.best === o.id
                    const isBackup = v.decision?.backup === o.id
                    const isPreview = previewFacility === o.id
                    const fac = v.facilities?.find((f) => f.id === o.id)
                    const otherClaims = (v.allClaims ?? []).filter(
                      (c) => c.facility === o.id && c.caseId !== v.caseId,
                    )
                    const obsSummary = (v.needs ?? []).map((req) => {
                      const obs = fac?.observations.find((x) => x.resource === req)
                      const otherCount = otherClaims.filter((c) => c.resource === req).length
                      const gross = obs?.count
                      const effective =
                        gross != null
                          ? Math.max(0, gross - (obs?.basis === 'gross' ? otherCount : 0))
                          : null
                      return { req, obs, otherCount, effective }
                    })

                    return (
                      <article
                        key={o.id}
                        className={`candidate-card option status-${o.status}${isApproved ? ' is-approved' : ''}${isPreview ? ' is-preview' : ''}`}
                        onClick={() => {
                          if (o.route && !isApproved) {
                            setPreviewFacility((prev) => (prev === o.id ? null : o.id))
                          }
                        }}
                      >
                        <div className="cand-head">
                          <div className="cand-title">
                            <strong>{o.name}</strong>
                            <Status
                              tone={
                                o.status === 'qualified'
                                  ? 'ok'
                                  : o.status === 'unverified'
                                    ? 'warn'
                                    : 'bad'
                              }
                              label={o.status === 'qualified' ? 'Provisional' : o.status}
                            />
                            {isApproved && <Status tone="ok" label="Approved" />}
                            {!isApproved && isBest && <Status tone="info" label="Recommended" />}
                            {!isApproved && isBackup && <Status tone="info" label="Backup" />}
                          </div>
                          <div className="cand-eta">
                            <strong>{eta(o)}</strong>
                            <small>
                              {o.route ? `${o.route.low}–${o.route.high} min` : 'No route'} · Handoff{' '}
                              {time(o.handoff)} · Through {time(o.through)}
                            </small>
                          </div>
                        </div>

                        <div className="cand-resources">
                          {obsSummary.map(({ req, obs, otherCount, effective }) => (
                            <span key={req} className="res-chip">
                              <b>{resourceLabel(req)}</b>:{' '}
                              {obs == null ? (
                                'unknown'
                              ) : (
                                <>
                                  {effective} eff ({obs.count} {obs.basis}
                                  {otherCount > 0 ? ` − ${otherCount} reserved` : ''})
                                </>
                              )}
                              {obs && (
                                <SourceAge
                                  source={obs.source}
                                  observedAt={obs.observedAt}
                                  now={v.now}
                                  freshUntil={obs.freshUntil}
                                />
                              )}
                            </span>
                          ))}
                        </div>

                        {o.reasons.length > 0 && (
                          <ul className="reasons">
                            {o.reasons.map((r) => (
                              <li key={r}>{r}</li>
                            ))}
                          </ul>
                        )}

                        <div className="cand-actions" onClick={(e) => e.stopPropagation()}>
                          {o.route && !isApproved && (
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => setPreviewFacility(isPreview ? null : o.id)}
                            >
                              {isPreview ? 'Hide preview' : 'Preview route'}
                            </button>
                          )}
                          <button
                            type="button"
                            className={isBest && !isApproved ? 'btn-primary' : undefined}
                            disabled={o.status !== 'qualified' || isApproved || isClosed}
                            onClick={() => send({ type: 'approve', facility: o.id })}
                          >
                            {isApproved
                              ? 'Approved'
                              : v.destination
                                ? `Switch & Pre-Alert (${o.id})`
                                : `Approve & Pre-Alert (${o.id})`}
                          </button>
                          <a className="btn-link" href={roleUrl('desk', v.caseId, o.id)}>
                            Desk {o.id}
                          </a>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Contextual Bottom Drawer */}
          <DetailDrawer
            tabs={[
              { id: 'audit', label: 'Audit log', count: v.history?.length ?? 0 },
              { id: 'claims', label: 'Active claims', count: v.claims?.length ?? 0 },
              { id: 'needs', label: 'Requirements', count: v.needs?.length ?? 0 },
              { id: 'case', label: 'Case Controls & Family' },
            ]}
            active={drawerTab}
            onSelect={setDrawerTab}
          >
            {drawerTab === 'audit' && (
              <DataTable
                headers={['Time (IST)', 'Version', 'Role', 'Action', 'Reason']}
                rows={(v.history ?? []).map((h) => [
                  time(h.at),
                  `v${h.version}`,
                  h.role,
                  h.type,
                  h.reason,
                ])}
                empty="No audit events recorded yet."
              />
            )}

            {drawerTab === 'claims' && (
              <DataTable
                headers={['Facility', 'Resource', 'Status', 'Valid until (IST)']}
                rows={(v.claims ?? []).map((c) => [
                  c.facility,
                  resourceLabel(c.resource),
                  <Status
                    key={`${c.facility}-${c.resource}`}
                    tone={c.status === 'active' ? 'ok' : c.status === 'consumed' ? 'info' : 'muted'}
                    label={c.status}
                  />,
                  time(c.until),
                ])}
                empty="No resource claims for this case."
              />
            )}

            {drawerTab === 'needs' && <NeedsPanel v={v} send={send} writeError={writeError} />}

            {drawerTab === 'case' && (
              <div className="drawer-case-grid">
                <div className="panel">
                  <h3>Family tracking link</h3>
                  <p className="subtext">
                    The family endpoint returns destination, ETA, status, and updatedAt only, and
                    expires after 30 simulated minutes or on revoke/reset.
                  </p>
                  <ActionBar>
                    <button
                      type="button"
                      disabled={isClosed}
                      onClick={() => send({ type: 'share' })}
                    >
                      Create family link
                    </button>
                    <button type="button" onClick={() => send({ type: 'revoke' })}>
                      Revoke links
                    </button>
                    {link && (
                      <a className="btn-link" href={link}>
                        Open family view
                      </a>
                    )}
                  </ActionBar>
                </div>

                <div className="panel">
                  <h3>Switch or create synthetic case</h3>
                  <div className="row">
                    {(v.caseIds ?? []).map((id) => (
                      <a
                        key={id}
                        href={roleUrl('dispatch', id)}
                        className={`btn-link${id === v.caseId ? ' is-current' : ''}`}
                      >
                        {id}
                      </a>
                    ))}
                  </div>
                  <div className="row">
                    <input
                      aria-label="New case ID"
                      value={newCase}
                      onChange={(e) => setNewCase(e.target.value)}
                      placeholder="aw03"
                    />
                    <button type="button" onClick={handleCreateCase}>
                      New synthetic case
                    </button>
                  </div>
                  <div className="row">
                    {!confirmCancel ? (
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={isClosed}
                        onClick={() => setConfirmCancel(true)}
                      >
                        Cancel case
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => {
                            send({ type: 'cancel' })
                            setConfirmCancel(false)
                          }}
                        >
                          Confirm cancel {v.caseId}
                        </button>
                        <button type="button" onClick={() => setConfirmCancel(false)}>
                          Keep active
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="panel">
                  <h3>Manual call-to-verify note (local UI)</h3>
                  <p className="subtext">
                    No live telephony is connected. Record verification by updating readiness at the
                    hospital desk.
                  </p>
                  <input
                    aria-label="Call verification log"
                    placeholder="e.g. Called Desk B at 17:04 — awaiting extension"
                    value={callNote}
                    onChange={(e) => setCallNote(e.target.value)}
                  />
                  {callNote && (
                    <p className="subtext">
                      Logged locally at {time(v.now)} IST: {callNote}
                    </p>
                  )}
                </div>
              </div>
            )}
          </DetailDrawer>
        </div>
      )}

      {section === 'incidents' && (
        <section className="panel">
          <div className="line">
            <div>
              <h2>Synthetic incidents</h2>
              <p className="subtext">
                Active and closed cases in the local SQLite store. Select a case to inspect in
                Command centre.
              </p>
            </div>
            <div className="row">
              <input
                aria-label="Search incidents"
                placeholder="Search case ID, ambulance, destination, or clinical need…"
                value={incidentSearch}
                onChange={(e) => setIncidentSearch(e.target.value)}
              />
              <select
                aria-label="Filter incident status"
                value={incidentFilter}
                onChange={(e) => setIncidentFilter(e.target.value as 'all' | 'active' | 'closed')}
              >
                <option value="all">All statuses</option>
                <option value="active">Active only</option>
                <option value="closed">Completed / Cancelled</option>
              </select>
            </div>
          </div>

          <ConflictNotice writeError={writeError} />
          {createError && <p className="bad">{createError}</p>}

          <div className="row">
            <input
              aria-label="New synthetic case ID"
              value={newCase}
              onChange={(e) => setNewCase(e.target.value)}
              placeholder="aw03"
            />
            <button type="button" className="btn-primary" onClick={handleCreateCase}>
              Create synthetic case
            </button>
          </div>

          <DataTable
            headers={[
              'Case ID',
              'Ambulance',
              'Journey',
              'Checkpoint',
              'Destination',
              'Requirements',
              'Updated (IST)',
              'Open',
            ]}
            rows={filteredIncidents.map((c) => [
              <strong key={c.id}>{c.id}</strong>,
              c.ambulance,
              <Status
                key={`${c.id}-j`}
                tone={c.journey === 'handoff' ? 'ok' : c.journey === 'cancelled' ? 'bad' : 'info'}
                label={c.journey}
              />,
              nodes[c.position]?.label ?? c.position,
              c.destination
                ? `${c.destination} · ${nodes[c.destination]?.label ?? ''}`
                : 'Unassigned',
              formatNeeds(c.needs),
              time(c.updatedAt),
              <a key={`${c.id}-go`} className="btn-link" href={roleUrl('dispatch', c.id)}>
                Inspect
              </a>,
            ])}
            empty="No matching synthetic incidents."
          />
        </section>
      )}

      {section === 'network' && (
        <section className="panel">
          <div className="line">
            <div>
              <h2>Hospital network &amp; readiness matrix</h2>
              <p className="subtext">
                Synthetic facilities only. Gross vs reserved vs effective capacity; missing
                observations are unknown, never zero.
              </p>
            </div>
            <div className="row">
              <input
                aria-label="Search hospital directory"
                placeholder="Search hospital or clinical capability…"
                value={networkSearch}
                onChange={(e) => setNetworkSearch(e.target.value)}
              />
              <select
                aria-label="Filter by capability"
                value={capabilityFilter}
                onChange={(e) => setCapabilityFilter(e.target.value)}
              >
                <option value="all">All capabilities</option>
                {codes.map((c) => (
                  <option key={c} value={c}>
                    {resourceLabel(c)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by freshness"
                value={freshnessFilter}
                onChange={(e) => setFreshnessFilter(e.target.value as 'all' | 'fresh' | 'stale')}
              >
                <option value="all">All freshness</option>
                <option value="fresh">Fresh feeds only</option>
                <option value="stale">Has stale / unknown</option>
              </select>
              <select
                aria-label="Filter by eligibility"
                value={eligibilityFilter}
                onChange={(e) =>
                  setEligibilityFilter(e.target.value as 'all' | 'qualified' | 'excluded')
                }
              >
                <option value="all">All eligibility</option>
                <option value="qualified">Qualified for active case</option>
                <option value="excluded">Excluded / unverified</option>
              </select>
            </div>
          </div>

          {!filteredFacilities.length ? (
            <EmptyState
              title="No matching hospitals"
              detail="Adjust your search or capability, freshness, and eligibility filters."
            />
          ) : (
            <div className="network-grid">
              {filteredFacilities.map((fac) => {
                const facClaims = (v.allClaims ?? []).filter((c) => c.facility === fac.id)
                const opt = options.find((o) => o.id === fac.id)
                const isSelected = selectedFacilityId === fac.id
                return (
                  <article key={fac.id} className="panel network-card">
                    <div className="line">
                      <div>
                        <h3>{fac.name}</h3>
                        <p className="subtext">
                          Handover: {fac.handover} min · Capabilities: {fac.capabilities.length}/20
                        </p>
                      </div>
                      <div className="row">
                        {opt && (
                          <Status
                            tone={
                              opt.status === 'qualified'
                                ? 'ok'
                                : opt.status === 'unverified'
                                  ? 'warn'
                                  : 'bad'
                            }
                            label={opt.status}
                          />
                        )}
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => setSelectedFacilityId(isSelected ? null : fac.id)}
                        >
                          {isSelected ? 'Close details' : 'Facility drawer'}
                        </button>
                        <a className="btn-link" href={roleUrl('desk', v.caseId, fac.id)}>
                          Open Desk {fac.id}
                        </a>
                      </div>
                    </div>
                    <DataTable
                      headers={[
                        'Resource',
                        'Gross',
                        'Reserved',
                        'Effective',
                        'Through (IST)',
                        'Source & Freshness',
                      ]}
                      rows={fac.capabilities.map((cap) => {
                        const obs = fac.observations.find((o) => o.resource === cap)
                        const held = facClaims.filter((c) => c.resource === cap).length
                        const eff =
                          obs == null
                            ? null
                            : Math.max(0, obs.count - (obs.basis === 'gross' ? held : 0))
                        return [
                          resourceLabel(cap),
                          obs ? `${obs.count} (${obs.basis})` : '—',
                          held,
                          eff == null ? (
                            <span key={`${fac.id}-${cap}-unk-eff`} className="matrix-unknown">
                              Unknown
                            </span>
                          ) : (
                            <strong key={`${fac.id}-${cap}-eff`}>{eff}</strong>
                          ),
                          obs ? time(obs.availableThrough) : '—',
                          obs ? (
                            <SourceAge
                              key={`${fac.id}-${cap}-src`}
                              source={obs.source}
                              observedAt={obs.observedAt}
                              now={v.now}
                              freshUntil={obs.freshUntil}
                            />
                          ) : (
                            <Status key={`${fac.id}-${cap}-unk`} tone="muted" label="unknown" />
                          ),
                        ]
                      })}
                    />
                  </article>
                )
              })}
            </div>
          )}

          {selectedFacility && (
            <DetailDrawer
              tabs={[
                {
                  id: 'detail',
                  label: `${selectedFacility.name} · Details & Call-to-Verify`,
                },
              ]}
              active="detail"
              onSelect={() => setSelectedFacilityId(null)}
            >
              <div className="drawer-case-grid">
                <div className="panel">
                  <h3>Eligibility & Inbound Commitments</h3>
                  {selectedFacilityOption ? (
                    <p className="subtext">
                      Active case status: <strong>{selectedFacilityOption.status}</strong>
                      {selectedFacilityOption.reasons.length > 0
                        ? ` — ${selectedFacilityOption.reasons.join('; ')}`
                        : ''}
                    </p>
                  ) : (
                    <p className="subtext">No active case evaluation.</p>
                  )}
                  <DataTable
                    headers={['Case', 'Resource', 'Status', 'Until (IST)']}
                    rows={(v.allClaims ?? [])
                      .filter((c) => c.facility === selectedFacility.id)
                      .map((c) => [
                        c.caseId,
                        resourceLabel(c.resource),
                        c.status,
                        time(c.until),
                      ])}
                    empty="No active inbound commitments."
                  />
                </div>

                <div className="panel">
                  <h3>Operator Call-to-Verify Cue (Local UI)</h3>
                  <p className="subtext">
                    No external telephony is connected. Log a manual verification attempt locally,
                    then update readiness at Desk {selectedFacility.id}.
                  </p>
                  <div className="row">
                    <input
                      aria-label={`Call verification note for ${selectedFacility.id}`}
                      placeholder={`Called Desk ${selectedFacility.id} to verify readiness…`}
                      value={facilityCallDraft}
                      onChange={(e) => setFacilityCallDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => logFacilityCall(selectedFacility.id)}
                    >
                      Log call note
                    </button>
                  </div>
                  {(callLogs[selectedFacility.id] ?? []).length > 0 && (
                    <ul className="reasons">
                      {(callLogs[selectedFacility.id] ?? []).map((entry, idx) => (
                        <li key={idx}>
                          {time(entry.at)} IST — {entry.note}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </DetailDrawer>
          )}
        </section>
      )}

      {section === 'fleet' && (
        <div className="ops-wrap">
          <RouteMapView v={v} mode="fleet" />
          <section className="panel">
            <div className="line">
              <div>
                <h2>Synthetic fleet status</h2>
                <p className="subtext">
                  Derived strictly from active case assignments in SQLite. Zero fake vehicles or
                  simulated GPS.
                </p>
              </div>
            </div>
            <DataTable
              headers={[
                'Vehicle (Synthetic)',
                'Case ID',
                'Journey',
                'Reported position',
                'Approved destination',
                'Requirements',
                'Last update (IST)',
              ]}
              rows={(v.casesSummary ?? []).map((c) => [
                <strong key={`${c.id}-amb`}>{c.ambulance}</strong>,
                <a key={`${c.id}-lnk`} className="btn-link" href={roleUrl('dispatch', c.id)}>
                  {c.id}
                </a>,
                <Status
                  key={`${c.id}-fj`}
                  tone={c.journey === 'handoff' ? 'ok' : c.journey === 'cancelled' ? 'bad' : 'info'}
                  label={c.journey}
                />,
                nodes[c.position]?.label ?? c.position,
                c.destination
                  ? `${c.destination} · ${nodes[c.destination]?.label ?? ''}`
                  : 'Awaiting approval',
                formatNeeds(c.needs),
                time(c.updatedAt),
              ])}
              empty="No synthetic vehicles active."
            />
          </section>
        </div>
      )}

      {section === 'audit' && (
        <section className="panel">
          <div className="line">
            <div>
              <h2>Audit &amp; evidence log</h2>
              <p className="subtext">
                Read-only chronological lifecycle history with conflict and rejection visibility.
              </p>
            </div>
            <div className="row">
              <button type="button" className="btn-primary" onClick={exportSanitizedJson}>
                Export sanitized JSON
              </button>
            </div>
          </div>

          <ConflictNotice writeError={writeError} />

          <div className="row">
            <input
              aria-label="Search audit events"
              placeholder="Search actor, reason, key, or event type…"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
            />
            <select
              aria-label="Filter audit event type"
              value={auditTypeFilter}
              onChange={(e) => setAuditTypeFilter(e.target.value)}
            >
              <option value="all">All event types</option>
              {auditTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <label className="row">
              <input
                type="checkbox"
                checked={auditOnlyConflicts}
                onChange={(e) => setAuditOnlyConflicts(e.target.checked)}
              />
              <span>Conflicts &amp; rejections only</span>
            </label>
          </div>

          <DataTable
            headers={[
              'Time (IST)',
              'Case',
              'Version',
              'Actor / Role',
              'Event',
              'Reason',
              'Correlation key',
            ]}
            rows={filteredAudit.map((h) => {
              const flagged = isConflictOrRejection(h)
              return [
                time(h.at),
                h.caseId,
                `v${h.version}`,
                h.role,
                <Status
                  key={`${h.version}-${h.key}`}
                  tone={flagged ? 'bad' : 'info'}
                  label={h.type}
                />,
                h.reason,
                <code key={`${h.version}-${h.key}-k`}>{h.key}</code>,
              ]
            })}
            empty="No matching audit events."
          />
        </section>
      )}
    </div>
  )
}
