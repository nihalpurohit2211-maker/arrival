'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CaseSummary, View } from '../src/view.ts'
import {
  codes,
  MIN,
  PRESETS,
  type Needs,
  type Option,
  type PresetId,
  type Resource,
} from '../src/domain.ts'
import { nodes } from '../src/roads.ts'
import { eta, replyTime, roleUrl, time, type Send } from './shared'
import { RouteMap } from './RouteMap'
import { coverageBadge, formatMargin, WindowBar } from './WindowBar'
import {
  RESOURCE_GROUPS,
  RESOURCE_META,
  formatNeeds,
  resourceLabel,
  resourceShort,
} from './resources'
import { AuditTimeline, humanizeHandoffReason, humanizeText } from './AuditTimeline'

const isClosed = (v: View) => ['cancelled', 'handoff'].includes(v.journey)

function computeSplitAcceptUntil(splitDesk: View, facility: string): number {
  const isReconfirm = splitDesk.alert?.status === 'reconfirm'
  if (splitDesk.eta && splitDesk.eta[1] != null) {
    if (isReconfirm) {
      return Math.max(splitDesk.alert?.until ?? 0, splitDesk.eta[1] + 2 * MIN)
    }
    const pad = facility === 'C' && splitDesk.eta[1] - splitDesk.now <= 14 * MIN ? 7 * MIN : 3 * MIN
    return splitDesk.eta[1] + pad
  }
  return splitDesk.now + 16 * MIN
}

// D-21: per-resource readiness chip derived from the real engine assessment
// reasons on the current decision option (mirrors src/engine.ts `assess`).
function readinessChip(
  option: Option | undefined,
  resource: Resource,
): { text: string; cls: string; title: string } {
  const label = resourceShort(resource)
  const reasons = option?.reasons ?? []
  const checked = reasons.find((r) => r.startsWith(`${resource} × `))
  const coverageUnknown = reasons.includes(`${resource} coverage unknown`)
  const bad = (text: string, cls: string, reason: string) => ({
    text,
    cls,
    title: humanizeText(reason),
  })

  if (checked) {
    const free = Number(checked.slice(resource.length + 3).split(' ')[0])
    const count = Number.isFinite(free) ? ` ×${free}` : ''
    if (coverageUnknown) {
      return bad(
        `◐ ${label}${count} · coverage unknown`,
        'ia-chip-warn',
        `${resource} coverage unknown`,
      )
    }
    return {
      text: Number.isFinite(free) ? `✓ ${label} · ${free} available` : `✓ ${label} available`,
      cls: 'ia-chip-ok',
      title: humanizeText(checked),
    }
  }
  if (reasons.includes(`${resource} capability missing`))
    return bad(`■ ${label} not offered`, 'ia-chip-bad', `${resource} capability missing`)
  if (reasons.includes(`${resource} not reported`))
    return bad(`■ ${label} not reported`, 'ia-chip-bad', `${resource} not reported`)
  if (reasons.includes(`${resource} stale or invalid`))
    return bad(`◐ ${label} stale`, 'ia-chip-warn', `${resource} stale or invalid`)
  if (reasons.includes(`${resource} unavailable after reservations`))
    return bad(
      `■ ${label} unavailable`,
      'ia-chip-bad',
      `${resource} unavailable after reservations`,
    )
  if (coverageUnknown)
    return bad(
      `◐ ${label} coverage unknown`,
      'ia-chip-warn',
      `${resource} coverage unknown`,
    )
  if (option?.status === 'unavailable')
    return bad(`■ ${label} unavailable`, 'ia-chip-bad', option.reasons[0] ?? `${resource} unavailable`)
  if (option?.status === 'unverified')
    return bad(`◐ ${label} unverified`, 'ia-chip-warn', option.reasons[0] ?? `${resource} unverified`)
  if (option?.status === 'qualified')
    return {
      text: `✓ ${label} available`,
      cls: 'ia-chip-ok',
      title: humanizeText(`${resource} available`),
    }
  return { text: `○ ${label} unknown`, cls: 'ia-chip-neutral', title: 'No readiness assessment available' }
}

function GroupedNeedsEditor({
  v,
  send,
  onDone,
}: {
  v: View
  send: Send
  onDone?: () => void
}) {
  const [needs, setNeeds] = useState<Needs>(v.needs ?? ['slot', 'team'])
  const [preset, setPreset] = useState<PresetId | undefined>(v.preset)
  const [search, setSearch] = useState('')

  const q = search.trim().toLowerCase()
  const matches = (r: Resource) => {
    if (!q) return true
    const m = RESOURCE_META[r]
    return (
      m.label.toLowerCase().includes(q) ||
      m.short.toLowerCase().includes(q) ||
      m.group.toLowerCase().includes(q) ||
      m.aliases.some((a) => a.toLowerCase().includes(q))
    )
  }

  const unchanged =
    needs.length === (v.needs?.length ?? 0) &&
    needs.every((n) => (v.needs ?? []).includes(n))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p className="ia-muted">
        Trained crew selection only — never auto-diagnosis. Updating requirements triggers a fresh review.
      </p>

      <div className="ia-preset-row" role="group" aria-label="Emergency presets">
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            className={'ia-btn-sm' + (preset === id ? ' is-active' : '')}
            title={PRESETS[id].summary}
            onClick={() => {
              setPreset(id)
              setNeeds([...PRESETS[id].needs])
            }}
          >
            {PRESETS[id].label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <input
          aria-label="Find a clinical resource"
          placeholder="Search resources (e.g., ICU, CT, trauma, wide-bore)…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: '1 1 240px' }}
        />
        <span className="ia-chip ia-chip-neutral">{needs.length} selected</span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 10,
          maxHeight: 280,
          overflowY: 'auto',
          paddingRight: 4,
        }}
      >
        {RESOURCE_GROUPS.map((group) => {
          const items = codes.filter((r) => RESOURCE_META[r].group === group && matches(r))
          if (!items.length) return null
          return (
            <fieldset
              key={group}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '8px 10px',
                margin: 0,
                background: 'var(--canvas)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <legend
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--muted)',
                  padding: '0 4px',
                }}
              >
                {group}
              </legend>
              {items.map((r) => {
                const checked = needs.includes(r)
                return (
                  <label key={r} className="ia-check-item" style={{ fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setPreset(undefined)
                        setNeeds(checked ? needs.filter((n) => n !== r) : [...needs, r])
                      }}
                    />
                    <span>{resourceLabel(r)}</span>
                  </label>
                )
              })}
            </fieldset>
          )
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span className="ia-muted">Selected: {formatNeeds(needs)}</span>
        <button
          type="button"
          className="ia-btn-primary"
          disabled={isClosed(v) || !needs.length || unchanged}
          onClick={() => {
            send({ type: 'needs', needs, ...(preset ? { preset } : {}) })
            onDone?.()
          }}
        >
          Update requirements
        </button>
      </div>
    </div>
  )
}

function getFreshnessInfo(v: View, facilityId: string): { label: string; cls: string } {
  const facility = v.facilities?.find((f) => f.id === facilityId)
  if (!facility) return { label: 'Readiness unknown', cls: 'ia-chip-neutral' }
  const required = v.needs ?? []
  if (!required.length) return { label: 'No needs set', cls: 'ia-chip-neutral' }
  let stale = 0
  let missing = 0
  for (const r of required) {
    if (!facility.capabilities.includes(r)) {
      missing += 1
      continue
    }
    const obs = facility.observations.find((o) => o.resource === r)
    if (!obs || obs.observedAt > v.now || !Number.isInteger(obs.count) || obs.count < 0) {
      missing += 1
    } else if (obs.freshUntil <= v.now) {
      stale += 1
    }
  }
  if (missing > 0) return { label: `Missing · ${missing}`, cls: 'ia-chip-warn' }
  if (stale > 0) return { label: `Stale · ${stale}`, cls: 'ia-chip-warn' }
  return { label: 'Data fresh', cls: 'ia-chip-ok' }
}

function getOptionBadge(
  v: View,
  o: Option,
  best: string | null,
  backup: string | null,
): { icon: string; label: string; cls: string; category: string } {
  const alert = v.alert
  const isApproved = v.destination === o.id
  const isThisAlert = alert?.facility === o.id

  if (isThisAlert && alert.status === 'withdrawn') {
    return { icon: '■', label: 'WITHDRAWN', cls: 'ia-band-bad', category: 'Withdrawn' }
  }
  if (isThisAlert && alert.status === 'declined') {
    return { icon: '■', label: 'DECLINED', cls: 'ia-band-bad', category: 'Declined' }
  }
  if (isThisAlert && alert.status === 'refused') {
    return { icon: '■', label: 'REFUSED', cls: 'ia-band-bad', category: 'Refused' }
  }
  if (isThisAlert && alert.status === 'expired') {
    return { icon: '■', label: 'EXPIRED', cls: 'ia-band-bad', category: 'Expired' }
  }

  if (isApproved) {
    if (isThisAlert && alert.status === 'accepted') {
      const tier = alert.sourceTier === 'phone' ? 'ACCEPTED · PHONE' : 'ACCEPTED · DESK'
      const cov = v.decision?.window.coverage
      const cls = cov === 'BREACH' ? 'ia-band-bad' : cov === 'TIGHT' ? 'ia-band-warn' : 'ia-band-ok'
      const icon = cov === 'BREACH' ? '▲' : cov === 'TIGHT' ? '◐' : '✓'
      return { icon, label: tier, cls, category: alert.sourceTier === 'phone' ? 'Accepted (Phone)' : 'Accepted (Desk)' }
    }
    if (isThisAlert && alert.status === 'reconfirm') {
      return { icon: '▲', label: 'RECONFIRM', cls: 'ia-band-bad', category: 'Reconfirm needed' }
    }
    if (isThisAlert && ['sent', 'received'].includes(alert.status)) {
      return {
        icon: '◐',
        label: alert.status === 'received' ? 'APPROVED · RECEIVED' : 'APPROVED · SENT',
        cls: 'ia-band-warn',
        category: 'Approved',
      }
    }
    const cb = coverageBadge(v.decision?.window.coverage ?? 'UNCONFIRMED')
    return { ...cb, category: 'Approved' }
  }

  if (o.status === 'qualified') {
    if (!v.destination && best === o.id) {
      return { icon: '★', label: 'PROPOSED', cls: 'ia-band-ok', category: 'Proposed' }
    }
    if (backup === o.id) {
      return { icon: '◇', label: 'BACKUP', cls: 'ia-band-ok', category: 'Backup' }
    }
    return { icon: '✓', label: 'QUALIFIED', cls: 'ia-band-ok', category: 'Qualified' }
  }

  if (o.status === 'unverified') {
    return { icon: '○', label: 'UNCONFIRMED', cls: 'ia-band-muted', category: 'Unconfirmed' }
  }
  return { icon: '■', label: 'UNAVAILABLE', cls: 'ia-band-bad', category: 'Unavailable' }
}

export function DispatchWorkspace({
  v,
  send,
  links,
  onSelectCase,
  onOpenDirector,
  split,
  onToggleSplit,
  onRefresh,
}: {
  v: View
  send: Send
  links: string[]
  onSelectCase: (id: string) => void
  onOpenDirector?: () => void
  split?: boolean
  onToggleSplit?: () => void
  onRefresh?: () => Promise<void>
}) {
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [drawer, setDrawer] = useState<'none' | 'inspector' | 'needs' | 'family' | 'audit' | 'phone'>('none')
  const [inspectId, setInspectId] = useState<string | null>(null)
  const [queueSearch, setQueueSearch] = useState('')
  const [queueOpen, setQueueOpen] = useState(true)
  const [phoneFacility, setPhoneFacility] = useState<string>(v.destination ?? 'B')
  const [phoneRole, setPhoneRole] = useState('EMO Duty Officer')
  const [phoneMinutes, setPhoneMinutes] = useState(16)
  const [splitDesk, setSplitDesk] = useState<View | null>(null)
  const [splitBusy, setSplitBusy] = useState(false)
  const [splitError, setSplitError] = useState('')
  const [splitStale, setSplitStale] = useState(false)
  const prevFocusRef = useRef<HTMLElement | null>(null)
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null)

  const d = v.decision!
  const targetId = v.destination ?? d.best ?? null
  const committedOption = v.destination ? d.options.find((o) => o.id === v.destination) : undefined
  const previewOption = previewId ? d.options.find((o) => o.id === previewId) : undefined
  const currentOption = committedOption ?? d.options.find((o) => o.id === targetId)
  const nearestA = d.options.find((o) => o.id === 'A')
  const w = d.window

  const totalLinks = v.activeLinkCount ?? links.length
  const hasLinks = totalLinks > 0 || links.length > 0
  const activeClaimsCount = v.claims?.filter((c) => c.status === 'active').length ?? 0
  const totalClaimsCount = v.claims?.length ?? 0
  const auditCount = v.history?.length ?? 0

  const splitFacility = v.destination ?? d.best ?? 'B'

  const caseSummaries: CaseSummary[] | null = v.cases ?? null
  const totalCaseCount = caseSummaries?.length ?? v.caseIds?.length ?? 1

  // Live multi-unit contention computed purely from real v.cases
  const destBuckets = new Map<string, string[]>()
  for (const c of caseSummaries ?? []) {
    if (c.journey !== 'open' && c.journey !== 'enroute') continue
    const target = c.destination ?? c.best
    if (!target) continue
    const units = destBuckets.get(target) ?? []
    units.push(c.caseId.toUpperCase())
    destBuckets.set(target, units)
  }
  let contestedDest: string | null = null
  let contestedUnits: string[] = []
  for (const [fac, units] of destBuckets.entries()) {
    if (units.length >= 2 && units.length > contestedUnits.length) {
      contestedDest = fac
      contestedUnits = units
    }
  }

  useEffect(() => {
    if (totalCaseCount > 1) setQueueOpen(true)
  }, [totalCaseCount])

  const openDrawer = useCallback((next: 'inspector' | 'needs' | 'family' | 'audit' | 'phone') => {
    if (drawer === 'none' && typeof document !== 'undefined') {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    if (next === 'phone') {
      const defFac = v.destination ?? d.best ?? v.facilities?.[0]?.id
      if (defFac) setPhoneFacility(defFac)
    }
    setDrawer(next)
  }, [drawer, v.destination, d.best, v.facilities])

  const closeDrawer = useCallback(() => {
    setDrawer('none')
    const el = prevFocusRef.current
    prevFocusRef.current = null
    if (el && el.isConnected) {
      requestAnimationFrame(() => el.focus())
    }
  }, [])

  useEffect(() => {
    if (drawer === 'none') return
    requestAnimationFrame(() => drawerCloseRef.current?.focus())
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDrawer()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawer, closeDrawer])

  useEffect(() => {
    const next = v.destination ?? d.best ?? v.facilities?.[0]?.id
    if (next) setPhoneFacility(next)
  }, [v.destination, d.best, v.caseId, v.facilities])

  useEffect(() => {
    if (!split) {
      setSplitDesk(null)
      setSplitError('')
      setSplitStale(false)
      return
    }
    let active = true
    const loadDesk = async () => {
      try {
        const res = await fetch(
          `/api?role=desk&facility=${splitFacility}&caseId=${v.caseId}`,
          { cache: 'no-store' },
        )
        if (!active) return
        if (res.ok) {
          setSplitDesk(await res.json())
          setSplitStale(false)
        } else {
          setSplitStale(true)
        }
      } catch {
        if (active) setSplitStale(true)
      }
    }
    void loadDesk()
    const timer = setInterval(() => void loadDesk(), 1500)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [split, splitFacility, v.caseId, v.version])

  const sendSplitDesk = async (fields: Record<string, unknown>) => {
    if (!splitDesk || splitBusy) return
    setSplitBusy(true)
    setSplitError('')
    try {
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'desk',
          caseId: splitDesk.caseId,
          version: splitDesk.version,
          epoch: splitDesk.epoch,
          key: `split-${crypto.randomUUID()}`,
          ...fields,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSplitError(
          typeof payload?.error === 'string'
            ? `Desk action rejected (${payload.error}). Refreshing state.`
            : `Desk action failed (HTTP ${res.status}).`,
        )
      }
      await onRefresh?.()
      const fresh = await fetch(
        `/api?role=desk&facility=${splitFacility}&caseId=${v.caseId}`,
        { cache: 'no-store' },
      )
      if (fresh.ok) setSplitDesk(await fresh.json())
    } catch {
      setSplitError('Network error while sending desk action. Check connection and retry.')
    } finally {
      setSplitBusy(false)
    }
  }

  const primaryAction = (() => {
    if (isClosed(v)) return null
    if (w.coverage === 'BREACH' && v.destination) {
      if (v.alert?.status === 'reconfirm') {
        if (d.backup) {
          return (
            <button
              type="button"
              className="ia-btn-primary"
              onClick={() => send({ type: 'approve', facility: d.backup! })}
            >
              Divert to {d.backup}
            </button>
          )
        }
        return null
      }
      if (v.alert?.status === 'accepted' && w.suggestedThrough) {
        return (
          <button
            type="button"
            className="ia-btn-primary"
            onClick={() =>
              send({
                type: 'reconfirm',
                facility: v.destination!,
                alertId: v.alert?.id,
              })
            }
          >
            Ask {v.destination} to extend to {time(w.suggestedThrough)}
          </button>
        )
      }
    }
    if (w.coverage === 'UNCONFIRMED' && !v.destination && d.best) {
      return (
        <button
          type="button"
          className="ia-btn-primary"
          onClick={() => send({ type: 'approve', facility: d.best! })}
        >
          Approve &amp; pre-alert {d.best}
        </button>
      )
    }
    if (
      (w.coverage === 'DECLINED' || w.coverage === 'WITHDRAWN' || w.coverage === 'EXPIRED') &&
      d.best
    ) {
      return (
        <button
          type="button"
          className="ia-btn-primary"
          onClick={() => send({ type: 'approve', facility: d.best! })}
        >
          Approve &amp; pre-alert {d.best}
        </button>
      )
    }
    if (w.coverage === 'UNCONFIRMED' && v.destination) {
      return (
        <button
          type="button"
          className="ia-btn-secondary"
          onClick={() => openDrawer('phone')}
        >
          Record phone confirmation
        </button>
      )
    }
    return null
  })()

  const secondaryAction = (() => {
    if (isClosed(v)) return null
    if (w.coverage === 'BREACH' && v.destination && v.alert?.status === 'reconfirm') {
      return (
        <span className="ia-chip ia-chip-warn" role="status">
          Extension requested — awaiting Desk {v.destination}
        </span>
      )
    }
    if (w.coverage === 'BREACH' && v.alert?.status === 'accepted' && d.backup) {
      return (
        <button
          type="button"
          className="ia-btn-secondary"
          onClick={() => send({ type: 'approve', facility: d.backup! })}
        >
          Divert to {d.backup}
        </button>
      )
    }
    return null
  })()

  const queueQuery = queueSearch.trim().toLowerCase()
  const filteredSummaryCases = caseSummaries
    ? caseSummaries.filter((c) => {
        if (!queueQuery) return true
        return (
          c.caseId.toLowerCase().includes(queueQuery) ||
          c.ambulance.toLowerCase().includes(queueQuery) ||
          (c.destination ?? '').toLowerCase().includes(queueQuery) ||
          c.coverage.toLowerCase().includes(queueQuery) ||
          c.position.toLowerCase().includes(queueQuery)
        )
      })
    : null
  const filteredCases = (v.caseIds ?? [v.caseId]).filter((id) =>
    id.toLowerCase().includes(queueQuery),
  )
  const visibleQueueCount = filteredSummaryCases ? filteredSummaryCases.length : filteredCases.length
  const inspected = d.options.find((o) => o.id === inspectId) ?? currentOption

  const splitAcceptUntil = splitDesk ? computeSplitAcceptUntil(splitDesk, splitFacility) : null
  const splitClosed = splitDesk ? isClosed(splitDesk) : false

  // D-21: split Desk context sourced from the real dispatch view state (same
  // window deadlines WindowBar shows) plus the engine's readiness assessment.
  const splitOption = d.options.find((o) => o.id === splitFacility)
  const splitFacilityLabel = nodes[splitFacility]?.label ?? splitFacility
  const splitRequired = v.needs ?? splitDesk?.needs ?? []
  const splitAlert = splitDesk?.alert ?? null
  const splitCommittedThrough =
    w.deadline ??
    (splitAlert &&
    splitAlert.until != null &&
    ['accepted', 'reconfirm', 'expired', 'completed'].includes(splitAlert.status)
      ? splitAlert.until
      : null)
  const splitReplyBy =
    w.responseDeadline ??
    (splitAlert && ['sent', 'received', 'reconfirm', 'timeout'].includes(splitAlert.status)
      ? splitAlert.replyBy
      : null)
  const splitIsAccepted = splitAlert?.status === 'accepted'
  const splitReplyByLabel =
    splitReplyBy != null
      ? replyTime(splitReplyBy)
      : splitIsAccepted
        ? 'Active'
        : '—'
  const splitReplyByHeading = splitIsAccepted && splitReplyBy == null ? 'Commitment' : 'Reply by'
  const splitOptionNote = splitOption?.reasons.find(
    (r) => !splitRequired.some((resource) => r.startsWith(`${resource} `)),
  )
  const splitMargin =
    splitCommittedThrough != null && splitDesk?.eta?.[1] != null
      ? (splitCommittedThrough - splitDesk.eta[1]) / MIN
      : null
  const splitLiveBadge = (() => {
    if (!splitAlert) return null
    if (splitAlert.status === 'reconfirm') {
      return {
        cls: 'ia-band-bad',
        text:
          splitMargin != null
            ? `▲ ${formatMargin(splitMargin)} RECONFIRM`
            : '▲ RECONFIRM',
      }
    }
    if (splitAlert.status === 'accepted') {
      if (splitMargin != null && splitMargin < 0) {
        return { cls: 'ia-band-bad', text: `▲ ${formatMargin(splitMargin)} BREACH` }
      }
      if (splitMargin != null && splitMargin <= 2) {
        return { cls: 'ia-band-warn', text: `◐ ${formatMargin(splitMargin)} TIGHT` }
      }
      if (splitMargin != null) {
        return { cls: 'ia-band-ok', text: `✓ ${formatMargin(splitMargin)} COVERED` }
      }
      return { cls: 'ia-band-ok', text: '✓ ACCEPTED' }
    }
    if (['sent', 'received'].includes(splitAlert.status)) {
      return { cls: 'ia-band-warn', text: '○ AWAITING REPLY' }
    }
    return { cls: 'ia-band-muted', text: `■ ${splitAlert.status.toUpperCase()}` }
  })()

  const gridStyle = split
    ? { gridTemplateColumns: 'minmax(0, 1fr) 310px 260px' }
    : !queueOpen
      ? { gridTemplateColumns: 'minmax(0, 1fr) 330px' }
      : undefined

  const optionRank = (o: Option) => {
    const isDest = v.destination === o.id
    if (o.status === 'qualified') return isDest ? 0 : 1
    if (isDest) return 2
    if (o.status === 'unverified') return 3
    return 4
  }
  const sortedOptions = [...d.options].sort(
    (a, b) =>
      optionRank(a) - optionRank(b) ||
      (a.handoff ?? Infinity) - (b.handoff ?? Infinity) ||
      a.id.localeCompare(b.id, 'en'),
  )

  return (
    <div className="ia-command-layout">
      <style>{`
        .ia-subbar-group {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          max-width: 100%;
          gap: 2px;
          padding: 2px;
          border-radius: 8px;
          background: var(--surface-subtle, #f8faf8);
          border: 1px solid var(--border-subtle, #e5ebe8);
        }
        .ia-subbar-group > .ia-btn-sm {
          border-color: transparent;
          background: transparent;
          box-shadow: none;
          min-height: 24px;
          padding: 2px 7px;
        }
        .ia-subbar-group > .ia-btn-sm:hover:not(:disabled) {
          background: var(--surface, #ffffff);
          border-color: var(--border, #d5dfda);
        }
        .ia-subbar-group > .ia-btn-sm.is-active,
        .ia-subbar-actions .ia-btn-sm.is-active {
          background: var(--forest, #123b3a);
          border-color: var(--forest, #123b3a);
          color: #ffffff;
        }
        .ia-subbar-actions .ia-btn-sm.is-active:hover:not(:disabled) {
          background: var(--emerald-deep, #0b5239);
          border-color: var(--emerald-deep, #0b5239);
          color: #ffffff;
        }
        .ia-subbar-compact {
          flex-wrap: nowrap;
          gap: 8px;
        }
        .ia-subbar-compact .ia-subbar-left,
        .ia-subbar-compact .ia-subbar-actions {
          flex-wrap: nowrap;
          gap: 5px;
          min-width: 0;
        }
        .ia-subbar-compact .ia-btn-sm {
          white-space: nowrap;
          padding: 3px 8px;
          min-height: 26px;
          font-size: 12px;
        }
        .ia-subbar-needs-text {
          font-size: 12px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 260px;
        }
        .ia-candidate-select-btn {
          appearance: none;
          border: 0;
          background: transparent;
          padding: 0;
          margin: 0;
          min-height: 0;
          width: 100%;
          text-align: left;
          cursor: pointer;
          border-radius: 6px;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
          color: inherit;
        }
        .ia-candidate-select-btn:focus-visible {
          outline: 2px solid var(--forest, #123b3a);
          outline-offset: 2px;
        }
        .ia-candidate-link {
          appearance: none;
          border: 0;
          background: transparent;
          padding: 2px 4px;
          min-height: 26px;
          font-size: 11.5px;
          font-weight: 600;
          color: var(--muted, #4b5e5b);
          cursor: pointer;
          text-decoration: none;
          border-radius: 5px;
        }
        .ia-candidate-link:hover {
          color: var(--forest, #123b3a);
          background: var(--surface-subtle, #f6f8f6);
        }
        .ia-candidate-row-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding-top: 2px;
        }
        .ia-candidate-meta-links {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }
        .ia-drawer-backdrop {
          position: fixed;
          inset: 0;
          z-index: 60;
          background: rgba(11, 38, 37, 0.28);
          backdrop-filter: blur(2px);
          display: flex;
          justify-content: flex-end;
        }
        .ia-drawer-sheet {
          position: relative;
          width: min(460px, 94vw);
          height: 100vh;
          background: var(--surface, #ffffff);
          border-left: 1px solid var(--border, #cbd5d1);
          box-shadow: var(--shadow-lg, 0 18px 44px rgba(15, 47, 46, 0.16));
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .ia-drawer-sheet .ia-pane-head {
          padding: 14px 18px;
          border-bottom: 1px solid var(--border-subtle, #d9e1dd);
          flex-shrink: 0;
        }
        .ia-drawer-sheet .ia-drawer-body {
          flex: 1 1 auto;
          overflow-y: auto;
          padding: 16px 18px 24px;
        }
        .ia-provenance-strip {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 5px;
          padding: 2px 0 0;
          min-width: 0;
        }
        .ia-prov-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          line-height: 1.25;
          font-weight: 600;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid #d5dfda;
          background: #f4f7f5;
          color: #3d4f4c;
          white-space: nowrap;
        }
        .ia-prov-pill.is-map {
          background: #e8f5ee;
          border-color: #b7dcc8;
          color: #0f6242;
        }
        .ia-prov-pill.is-sim {
          background: #fdf4e3;
          border-color: #ebd09a;
          color: #8a560b;
        }
        .ia-prov-pill.is-monsoon-active {
          background: #fdeceb;
          border-color: #eab5b0;
          color: #a93228;
          font-weight: 700;
        }
        .ia-contention-banner {
          display: flex;
          align-items: flex-start;
          gap: 6px;
          padding: 7px 8px;
          border-radius: 8px;
          border: 1px solid #e6c687;
          background: #fef6e6;
          color: #6b450b;
          font-size: 11px;
          line-height: 1.3;
          font-weight: 600;
        }
        .ia-candidates-pane {
          position: relative;
        }
        .ia-candidates-pane::after {
          content: '';
          position: sticky;
          display: block;
          bottom: 0;
          left: 0;
          right: 0;
          height: 22px;
          margin-top: -22px;
          pointer-events: none;
          background: linear-gradient(to bottom, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.94));
        }
        .ia-candidates-pane .ia-candidate-list {
          padding-bottom: 18px;
          gap: 7px;
        }
        .ia-candidates-pane .ia-candidate-card {
          padding: 8px 10px;
          gap: 5px;
        }
        .ia-contended-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 10px;
          line-height: 1.2;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: #fef6e6;
          border: 1px solid #e6c687;
          color: #7a4c08;
          white-space: nowrap;
        }
        .ia-candidate-approve-quiet {
          min-height: 34px;
          padding: 4px 10px;
          border-color: #8ab8a4;
          background: #f5fbf8;
          color: #0f5f40;
          font-weight: 650;
        }
        .ia-candidate-approve-quiet:hover:not(:disabled) {
          background: #e6f4ed;
          border-color: #237b57;
          color: #0b4a31;
        }
        .ia-candidate-approve-quiet:disabled {
          opacity: 0.48;
          border-color: var(--border, #d5dfda);
          background: var(--canvas, #f4f6f4);
          color: var(--muted, #51615c);
        }
      `}</style>
      {/* Compact single-line workstation subbar */}
      <div className="ia-subbar ia-subbar-compact">
        <div className="ia-subbar-left">
          <button
            type="button"
            className="ia-btn-sm"
            aria-expanded={queueOpen}
            onClick={() => setQueueOpen((o) => !o)}
            title={queueOpen ? 'Collapse case queue' : 'Show case queue'}
            style={{ display: split ? 'none' : undefined }}
          >
            {queueOpen ? 'Hide queue' : `Queue (${visibleQueueCount})`}
          </button>
          <span className="ia-chip ia-chip-neutral">{v.caseId.toUpperCase()}</span>
          <span className="ia-subbar-needs-text" title={`Required: ${formatNeeds(v.needs)}`}>
            <strong style={{ color: 'var(--muted)', fontWeight: 600 }}>Required:</strong>{' '}
            {formatNeeds(v.needs)}
          </span>
          {v.handoffException && (
            <span className="ia-band ia-band-bad" style={{ whiteSpace: 'nowrap' }}>
              ▲ Handoff exception: {humanizeHandoffReason(v.handoffException.reason)}
            </span>
          )}
        </div>

        <div className="ia-subbar-actions">
          <button
            type="button"
            className={'ia-btn-sm' + (drawer === 'needs' ? ' is-active' : '')}
            onClick={() => (drawer === 'needs' ? closeDrawer() : openDrawer('needs'))}
          >
            Needs
          </button>
          <button
            type="button"
            className={'ia-btn-sm' + (drawer === 'phone' ? ' is-active' : '')}
            onClick={() => (drawer === 'phone' ? closeDrawer() : openDrawer('phone'))}
          >
            Phone verify
          </button>
          <button
            type="button"
            className={'ia-btn-sm' + (drawer === 'family' ? ' is-active' : '')}
            onClick={() => (drawer === 'family' ? closeDrawer() : openDrawer('family'))}
          >
            Family ({totalLinks})
          </button>
          <button
            type="button"
            className={'ia-btn-sm' + (drawer === 'audit' ? ' is-active' : '')}
            onClick={() => (drawer === 'audit' ? closeDrawer() : openDrawer('audit'))}
          >
            Audit ({auditCount})
          </button>
          {onToggleSplit && (
            <button
              type="button"
              className={'ia-btn-sm' + (split ? ' is-active' : '')}
              onClick={onToggleSplit}
            >
              {split ? 'Single view' : 'Split desk'}
            </button>
          )}
          {onOpenDirector && (
            <button type="button" className="ia-btn-sm" onClick={onOpenDirector}>
              Demo Director
            </button>
          )}
        </div>
      </div>

      {/* Main grid */}
      <div className={'ia-command-grid' + (split ? ' is-split' : '')} style={gridStyle}>
        {/* Left Incident Queue */}
        {queueOpen && !split && (
          <aside className="ia-queue-pane" aria-label="Incident queue">
            <div className="ia-pane-head">
              <h2>Queue ({visibleQueueCount})</h2>
              <button
                type="button"
                className="ia-btn-sm"
                onClick={() =>
                  send({ type: 'create', caseId: 'aw' + Math.floor(100 + Math.random() * 899) })
                }
              >
                + New
              </button>
            </div>
            <input
              aria-label="Filter cases"
              placeholder="Search case…"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
            />
            {contestedDest && (
              <div
                className="ia-contention-banner"
                role="status"
                title={`Contending units: ${contestedUnits.join(', ')}`}
              >
                <span aria-hidden="true">⚡</span>
                <span>
                  {contestedUnits.length} units contending for {contestedDest} · Atomic lock
                  prevents double-booking
                </span>
              </div>
            )}
            <ul className="ia-case-list">
              {filteredSummaryCases
                ? filteredSummaryCases.map((c) => {
                    const selected = c.caseId === v.caseId
                    const isCaseDone = c.journey === 'handoff' || c.journey === 'cancelled'
                    const cb = isCaseDone
                      ? {
                          icon: c.journey === 'handoff' ? '✓' : '■',
                          label: c.journey === 'handoff' ? 'DONE' : 'CLOSED',
                          cls: c.journey === 'handoff' ? 'ia-band-ok' : 'ia-band-muted',
                        }
                      : coverageBadge(c.coverage)
                    const ambLabel = c.ambulance ? c.ambulance.toUpperCase() : ''
                    const destLabel = c.destination
                      ? `→ ${c.destination}`
                      : c.best
                        ? `Best ${c.best}`
                        : 'No dest'
                    return (
                      <li key={c.caseId}>
                        <button
                          type="button"
                          className={'ia-case-btn' + (selected ? ' is-selected' : '')}
                          onClick={() => onSelectCase(c.caseId)}
                          style={{
                            flexDirection: 'column',
                            alignItems: 'stretch',
                            gap: 4,
                            padding: '6px 7px',
                            whiteSpace: 'normal',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 4,
                              flexWrap: 'wrap',
                            }}
                          >
                            <strong style={{ fontSize: 12 }}>
                              {c.caseId.toUpperCase()}
                              {ambLabel && ambLabel !== c.caseId.toUpperCase()
                                ? ` · ${ambLabel}`
                                : ''}
                            </strong>
                            <span
                              className={`ia-band ${cb.cls}`}
                              style={{ fontSize: 9.5, padding: '1px 5px', letterSpacing: '0.02em' }}
                            >
                              <span aria-hidden="true">{cb.icon}</span> {cb.label}
                            </span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 4,
                              fontSize: 11,
                              color: 'var(--muted)',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>{destLabel}</span>
                            <span
                              style={{
                                fontWeight: 700,
                                color:
                                  c.margin == null
                                    ? 'var(--muted)'
                                    : c.margin < 0
                                      ? 'var(--critical)'
                                      : c.margin <= 2
                                        ? 'var(--tight)'
                                        : 'var(--approved)',
                              }}
                            >
                              {isCaseDone ? c.journey : formatMargin(c.margin)}
                            </span>
                          </div>
                          {c.hasException && (
                            <span
                              className="ia-chip ia-chip-bad"
                              style={{
                                fontSize: 10,
                                padding: '1px 5px',
                                alignSelf: 'flex-start',
                              }}
                            >
                              ▲ Review exception
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })
                : filteredCases.map((id) => {
                    const selected = id === v.caseId
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          className={'ia-case-btn' + (selected ? ' is-selected' : '')}
                          onClick={() => onSelectCase(id)}
                        >
                          <strong>{id.toUpperCase()}</strong>
                          <span
                            className={
                              selected ? 'ia-chip ia-chip-ok' : 'ia-chip ia-chip-neutral'
                            }
                            style={{ fontSize: 10.5, padding: '1px 6px' }}
                          >
                            {selected ? v.journey : 'Switch'}
                          </span>
                        </button>
                      </li>
                    )
                  })}
            </ul>
            {!visibleQueueCount && <p className="ia-muted">No matching cases.</p>}
          </aside>
        )}

        {/* Center Architectural Map */}
        <div className="ia-map-col">
          <RouteMap
            v={v}
            previewId={previewId}
            onSelectFacility={(id: string) => setPreviewId(id)}
          />

          {/* Explicit preview notice when inspecting a non-committed route */}
          {previewOption && previewOption.id !== v.destination && (
            <div
              className="ia-counterfactual"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                borderColor: 'var(--slate)',
                color: 'var(--graphite)',
              }}
            >
              <span>
                <strong>Previewing {nodes[previewOption.id]?.label ?? previewOption.name}</strong>{' '}
                ({eta(previewOption)}) — dashed route is not approved yet.
              </span>
              <button
                type="button"
                className="ia-btn-sm"
                onClick={() => setPreviewId(null)}
              >
                Clear preview
              </button>
            </div>
          )}

          {/* Computed counterfactual nearest-vs-selected strip */}
          {nearestA && nearestA.id !== targetId && (
            <div className="ia-counterfactual">
              <span>
                <strong>
                  Nearest {nodes[nearestA.id]?.label ?? nearestA.name} ({eta(nearestA)}):
                </strong>{' '}
                {humanizeText(
                  nearestA.reasons.find(
                    (r) =>
                      r.includes('unavailable') ||
                      r.includes('missing') ||
                      r.includes('Excluded') ||
                      r.includes('No open'),
                  ) ?? nearestA.status,
                )}{' '}
                — selecting {targetId ?? 'a qualified option'} avoids an unready first stop.
              </span>
            </div>
          )}

          {/* Compact 4-pill data sources & assumptions provenance strip */}
          <div className="ia-provenance-strip" aria-label="Data sources and assumptions">
            <span className="ia-prov-pill is-map">Map: Illustrative Mumbai</span>
            <span className="ia-prov-pill is-sim">Readiness: Simulated</span>
            <span className="ia-prov-pill">Routing: Local graph</span>
            <span
              className={
                'ia-prov-pill' +
                ((v.roads?.closed?.length ?? 0) > 0 ? ' is-monsoon-active' : '')
              }
            >
              {(v.roads?.closed?.length ?? 0) > 0 ? 'Monsoon: ACTIVE' : 'Monsoon: CLEAR'}
            </span>
          </div>
        </div>

        {/* Right Receiving Options Panel */}
        <aside className="ia-candidates-pane" aria-label="Receiving options">
          <div className="ia-pane-head">
            <h2>Receiving options</h2>
            <span className="ia-muted">
              {d.backup ? `Backup · ${nodes[d.backup]?.label ?? d.backup}` : 'No backup'}
            </span>
          </div>

          <div className="ia-candidate-list">
            {sortedOptions.map((o) => {
              const isApproved = v.destination === o.id
              const isPreview = previewId === o.id
              const qualified = o.status === 'qualified'
              const canApprove =
                qualified &&
                !isClosed(v) &&
                v.journey !== 'arrived' &&
                !(
                  isApproved &&
                  v.alert &&
                  ['sent', 'received', 'accepted', 'reconfirm'].includes(v.alert.status)
                )

              const badge = getOptionBadge(v, o, d.best, d.backup)
              const freshness = getFreshnessInfo(v, o.id)
              const contendingHere = destBuckets.get(o.id) ?? []
              const isContended = contendingHere.length >= 2

              const rawReason =
                o.reasons.find(
                  (r) =>
                    r.includes('unavailable') ||
                    r.includes('missing') ||
                    r.includes('stale') ||
                    r.includes('Excluded') ||
                    r.includes('No open') ||
                    r.includes('Coverage'),
                ) ?? o.reasons[0]

              const mainReason = rawReason ? humanizeText(rawReason) : 'All required resources ready'

              return (
                <article
                  key={o.id}
                  className={
                    'ia-candidate-card' +
                    (isApproved ? ' is-approved' : isPreview ? ' is-preview' : '')
                  }
                  aria-label={`Option ${o.name}, ${badge.category}`}
                >
                  <button
                    type="button"
                    className="ia-candidate-select-btn"
                    onClick={() => setPreviewId(o.id)}
                    aria-pressed={isPreview}
                    title={`Preview route to ${nodes[o.id]?.label ?? o.name}`}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: 13.5, lineHeight: 1.25 }}>
                        {nodes[o.id]?.label ?? o.name}
                        {isContended && (
                          <span
                            className="ia-contended-badge"
                            style={{ marginLeft: 5, verticalAlign: 'middle' }}
                            title={`Contending units: ${contendingHere.join(', ')}`}
                          >
                            ⚡ Contended
                          </span>
                        )}
                      </strong>
                      <span className="ia-candidate-eta" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        <span>{eta(o)}</span>
                        {o.through != null && (
                          <span> · until {time(o.through)}</span>
                        )}
                        {freshness.cls === 'ia-chip-warn' && (
                          <span style={{ color: 'var(--tight-ink)', fontWeight: 600 }}> · {freshness.label}</span>
                        )}
                      </span>
                    </div>
                    <span className={`ia-band ${badge.cls}`} style={{ whiteSpace: 'nowrap', fontSize: 10.5, flexShrink: 0 }}>
                      <span aria-hidden="true">{badge.icon}</span> {badge.label}
                    </span>
                  </button>

                  <p className="ia-candidate-reason">{mainReason}</p>

                  <div className="ia-candidate-row-actions">
                    <div className="ia-candidate-meta-links">
                      <button
                        type="button"
                        className="ia-candidate-link"
                        onClick={() => {
                          setInspectId(o.id)
                          openDrawer('inspector')
                        }}
                      >
                        Inspect
                      </button>
                      <a
                        className="ia-candidate-link"
                        href={roleUrl('desk', v.caseId, o.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Desk {o.id}
                      </a>
                    </div>
                    <button
                      type="button"
                      className={
                        isApproved
                          ? 'ia-btn-sm'
                          : !primaryAction && d.best === o.id
                            ? 'ia-btn-primary ia-btn-sm'
                            : 'ia-btn-secondary ia-btn-sm ia-candidate-approve-quiet'
                      }
                      disabled={!canApprove}
                      style={{ minHeight: 30, padding: '3px 10px' }}
                      onClick={() => send({ type: 'approve', facility: o.id })}
                    >
                      {isApproved ? 'Approved' : `Approve ${o.id}`}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </aside>

        {/* Optional Split Desk Pane */}
        {split && splitDesk && (
          <aside className="ia-split-desk" aria-label="Split receiving desk">
            <div className="ia-pane-head">
              <h2>Desk {splitFacility}</h2>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {splitStale && (
                  <span className="ia-chip ia-chip-warn" style={{ fontSize: 10, padding: '1px 6px' }} role="status">
                    Stale
                  </span>
                )}
                <span className="ia-chip ia-chip-neutral">v{splitDesk.version}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
              <span
                className={
                  'ia-chip ' +
                  (splitAlert && ['sent', 'received', 'accepted', 'reconfirm'].includes(splitAlert.status)
                    ? 'ia-chip-tier'
                    : 'ia-chip-neutral')
                }
                style={{ fontSize: 10.5, padding: '1px 7px' }}
              >
                ⇄ {splitAlert && ['sent', 'received', 'accepted', 'reconfirm'].includes(splitAlert.status)
                  ? 'Pre-alert live'
                  : 'Desk linked'}
              </span>
              {splitLiveBadge && (
                <span
                  className={`ia-band ${splitLiveBadge.cls}`}
                  style={{ fontSize: 10, padding: '1px 6px' }}
                >
                  {splitLiveBadge.text}
                </span>
              )}
            </div>

            {splitError && (
              <p
                className="ia-notice"
                role="alert"
                style={{ fontSize: 12, padding: '6px 8px' }}
              >
                {splitError}
              </p>
            )}

            {splitClosed ? (
              <p className="ia-muted">
                Journey closed ({splitDesk.journey}). Actions disabled.
              </p>
            ) : splitDesk.alert ? (
              <div className="ia-split-body">
                <p style={{ fontSize: 13 }}>
                  Alert{' '}
                  <span
                    className={
                      'ia-band ' +
                      (splitDesk.alert.status === 'accepted'
                        ? 'ia-band-ok'
                        : ['reconfirm', 'declined', 'withdrawn', 'refused', 'expired'].includes(
                              splitDesk.alert.status,
                            )
                          ? 'ia-band-bad'
                          : 'ia-band-warn')
                    }
                  >
                    {splitDesk.alert.status.toUpperCase()}
                  </span>{' '}
                  · ETA{' '}
                  <strong>
                    {splitDesk.eta
                      ? `${time(splitDesk.eta[0])}–${time(splitDesk.eta[1])}`
                      : '—'}
                  </strong>
                </p>

                {/* D-21: commitment deadlines + readiness context from the real view state */}
                <div
                  className="ia-desk-hero"
                  style={{ padding: '7px 10px', gap: '6px 16px' }}
                  role="group"
                  aria-label={`Commitment deadlines for Desk ${splitFacility}`}
                >
                  <div>
                    <small>Committed through</small>
                    <strong style={{ fontSize: 15 }}>
                      {splitCommittedThrough != null ? time(splitCommittedThrough) : '—'}
                    </strong>
                  </div>
                  <div>
                    <small>{splitReplyByHeading}</small>
                    <strong style={{ fontSize: 15 }}>{splitReplyByLabel}</strong>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label={`Required resource readiness at ${splitFacilityLabel}`}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}
                >
                  {splitRequired.length > 0 ? (
                    splitRequired.map((resource) => {
                      const chip = readinessChip(splitOption, resource)
                      return (
                        <span
                          key={resource}
                          className={`ia-chip ${chip.cls}`}
                          style={{ fontSize: 11, whiteSpace: 'normal' }}
                          title={`${splitFacilityLabel} · ${chip.title}`}
                        >
                          {chip.text}
                        </span>
                      )
                    })
                  ) : (
                    <span className="ia-muted" style={{ fontSize: 11.5 }}>
                      No resource requirements set
                    </span>
                  )}
                </div>

                {splitOptionNote && (
                  <p className="ia-muted" style={{ fontSize: 11.5, lineHeight: 1.3, margin: 0 }}>
                    {humanizeText(splitOptionNote)}
                  </p>
                )}

                <div className="ia-split-actions">
                  <button
                    type="button"
                    className="ia-btn-sm"
                    disabled={splitBusy || splitDesk.alert.status !== 'sent'}
                    onClick={() =>
                      void sendSplitDesk({
                        type: 'ack',
                        facility: splitFacility,
                        alertId: splitDesk.alert!.id,
                      })
                    }
                  >
                    {splitBusy ? 'Sending…' : 'Acknowledge'}
                  </button>
                  <button
                    type="button"
                    className="ia-btn-primary ia-btn-sm"
                    disabled={
                      splitBusy ||
                      splitDesk.journey === 'arrived' ||
                      !['sent', 'received', 'reconfirm'].includes(splitDesk.alert.status) ||
                      splitAcceptUntil == null
                    }
                    onClick={() =>
                      void sendSplitDesk({
                        type: 'accept',
                        facility: splitFacility,
                        alertId: splitDesk.alert!.id,
                        until: splitAcceptUntil,
                      })
                    }
                  >
                    {splitDesk.alert.status === 'reconfirm'
                      ? `Extend through ${time(splitAcceptUntil)}`
                      : `Accept through ${time(splitAcceptUntil)}`}
                  </button>
                  <button
                    type="button"
                    className="ia-btn-sm"
                    disabled={
                      splitBusy ||
                      !['sent', 'received', 'reconfirm'].includes(splitDesk.alert.status)
                    }
                    onClick={() =>
                      void sendSplitDesk({
                        type: 'decline',
                        facility: splitFacility,
                        alertId: splitDesk.alert!.id,
                      })
                    }
                  >
                    Decline
                  </button>
                </div>
              </div>
            ) : (
              <p className="ia-muted">No active alert at Desk {splitFacility}.</p>
            )}
          </aside>
        )}
      </div>

      {/* Pinned Arrival Window Bar — passes d.options for pre-approval ghost comparison */}
      <WindowBar
        now={v.now}
        destination={v.destination}
        journey={v.journey}
        alert={v.alert}
        windowState={w}
        options={d.options}
        earliest={v.destination != null ? (committedOption?.earliest ?? null) : null}
        latest={v.destination != null ? (committedOption?.latest ?? null) : null}
        primaryAction={primaryAction}
        secondaryAction={secondaryAction}
      />

      {/* Right-hand slide-over contextual drawer overlay */}
      {drawer !== 'none' && (
        <div className="ia-drawer-backdrop" onClick={closeDrawer}>
          <section
            className="ia-drawer-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ia-drawer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ia-pane-head">
              <h2 id="ia-drawer-title">
                {drawer === 'inspector' &&
                  `Decision inspector · ${inspected ? (nodes[inspected.id]?.label ?? inspected.name) : ''}`}
                {drawer === 'needs' && 'Clinical requirements & presets'}
                {drawer === 'phone' && 'Dispatcher phone-verified commitment'}
                {drawer === 'family' && `Family restricted links (${totalLinks} active)`}
                {drawer === 'audit' &&
                  `Audit timeline (${auditCount}) & claims (${activeClaimsCount} active / ${totalClaimsCount})`}
              </h2>
              <button
                ref={drawerCloseRef}
                type="button"
                className="ia-btn-sm"
                onClick={closeDrawer}
              >
                Close
              </button>
            </div>

            {drawer === 'inspector' && inspected && (
              <div className="ia-drawer-body">
                <p style={{ fontSize: 13 }}>
                  Route:{' '}
                  <strong>
                    {inspected.route?.path.map((id) => nodes[id]?.label ?? id).join(' → ') ||
                      'No open route'}
                  </strong>{' '}
                  · ETA <strong>{eta(inspected)}</strong> · Through{' '}
                  <strong>{time(inspected.through)}</strong>
                </p>
                <ul className="ia-reason-list">
                  {inspected.reasons.map((r, i) => (
                    <li key={i}>{humanizeText(r)}</li>
                  ))}
                </ul>
              </div>
            )}

            {drawer === 'needs' && (
              <div className="ia-drawer-body">
                <GroupedNeedsEditor v={v} send={send} onDone={closeDrawer} />
              </div>
            )}

            {drawer === 'phone' && (
              <div className="ia-drawer-body">
                <p className="ia-muted">
                  Use when a desk is silent (requires fresh readiness observations for required
                  resources). Recorded explicitly as <strong>Phone-verified</strong> — never displayed
                  as Desk-accepted.
                </p>
                <div className="ia-form-row">
                  <label>
                    Facility
                    <select
                      value={phoneFacility}
                      onChange={(e) => setPhoneFacility(e.target.value)}
                    >
                      {(v.facilities ?? []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {nodes[f.id]?.label ?? f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Contact role
                    <input
                      value={phoneRole}
                      onChange={(e) => setPhoneRole(e.target.value)}
                    />
                  </label>
                  <label>
                    Minutes from now (sim)
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={phoneMinutes}
                      onChange={(e) =>
                        setPhoneMinutes(Math.max(1, Math.min(120, Number(e.target.value) || 1)))
                      }
                      style={{ width: 96 }}
                    />
                  </label>
                  <div style={{ display: 'inline-flex', gap: 4 }}>
                    <button
                      type="button"
                      className="ia-btn-sm"
                      onClick={() => setPhoneMinutes(10)}
                    >
                      +10m
                    </button>
                    <button
                      type="button"
                      className="ia-btn-sm"
                      onClick={() => setPhoneMinutes(15)}
                    >
                      +15m
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ia-btn-primary"
                    disabled={isClosed(v)}
                    onClick={() => {
                      send({
                        type: 'phoneConfirm',
                        facility: phoneFacility,
                        contactRole: phoneRole,
                        until: v.now + phoneMinutes * MIN,
                      })
                      closeDrawer()
                    }}
                  >
                    Record phone confirmation ({time(v.now + phoneMinutes * MIN)})
                  </button>
                </div>
              </div>
            )}

            {drawer === 'family' && (
              <div className="ia-drawer-body">
                <p className="ia-muted">
                  Expiring, revocable read-only link. Shares only the approved destination,
                  estimated arrival band, and 4-step transfer progress. Exact coordinates,
                  clinical requirements, and internal notes are excluded.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  <span className="ia-chip ia-chip-neutral">
                    Active links on server: {totalLinks}
                  </span>
                  <button
                    type="button"
                    className="ia-btn-primary ia-btn-sm"
                    disabled={isClosed(v)}
                    onClick={() => send({ type: 'share', minutes: 120 })}
                  >
                    Create family link
                  </button>
                  {hasLinks && (
                    <button
                      type="button"
                      className="ia-btn-sm"
                      onClick={() => send({ type: 'revoke' })}
                    >
                      Revoke links
                    </button>
                  )}
                </div>
                {links.length > 0 ? (
                  <ul className="ia-reason-list" style={{ marginTop: 12 }}>
                    {links.map((l, idx) => (
                      <li key={idx}>
                        <a href={l} target="_blank" rel="noreferrer">
                          Open family view (link #{idx + 1})
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ia-muted" style={{ marginTop: 10 }}>
                    No links generated in this browser tab yet.
                    {totalLinks > 0 ? ' Existing active links can be revoked above.' : ''}
                  </p>
                )}
              </div>
            )}

            {drawer === 'audit' && (
              <div className="ia-drawer-body">
                <AuditTimeline history={v.history} claims={v.claims} now={v.now} />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
