'use client'

import { useMemo, useState } from 'react'
import { codes, MIN, type Audit, type Claim, type Role } from '../src/domain.ts'
import { nodes } from '../src/roads.ts'
import { replyTime, time } from './shared'
import { resourceLabel, resourceShort } from './resources'

const ROLE_LABELS: Record<Role, string> = {
  dispatch: 'Dispatch',
  desk: 'Hospital desk',
  crew: 'Clinical crew',
  driver: 'Driver',
  simulation: 'Simulation',
}

const AUDIT_TITLES: Record<string, string> = {
  create: 'Case created',
  approve: 'Pre-alert approved',
  sent: 'Pre-alert sent',
  proposal: 'Options evaluated',
  diversion: 'Destination diverted',
  ack: 'Desk acknowledged receipt',
  accept: 'Commitment accepted',
  phoneConfirm: 'Phone confirmation recorded',
  phone_confirm: 'Phone confirmation recorded',
  decline: 'Desk declined',
  extension_declined: 'Extension declined',
  withdraw: 'Commitment withdrawn',
  reconfirm: 'Reconfirmation requested',
  arrive: 'Ambulance arrived at door',
  refuse: 'Refused at door',
  handoff: 'Handoff completed',
  exception: 'Care-first exception',
  cancel: 'Case cancelled',
  needs: 'Requirements updated',
  position: 'Position reported',
  jump: 'Position jumped (sim)',
  eta: 'Arrival estimate updated',
  readiness: 'Readiness updated',
  travel: 'Travel simulated',
  advance: 'Clock advanced',
  flood: 'Flood scenario triggered',
  road: 'Road status changed',
  peak: 'Peak traffic toggled',
  reset: 'Scenario reset',
  share: 'Family link created',
  revoke: 'Family links revoked',
  claim: 'Resource claim updated',
  release: 'Claims released',
  timeout: 'Desk reply overdue',
  expire: 'Commitment expired',
  expired: 'Commitment expired',
  sync: 'State synchronized',
}

const EXCEPTION_LABELS: Record<string, string> = {
  no_desk_acceptance: 'No desk acceptance on record',
  no_active_commitment: 'No active commitment on record',
  unconfirmed_window: 'Arrival window unconfirmed',
  refused_at_door: 'Refused at hospital door',
  emergency_override: 'Emergency clinical override',
  crew_override: 'Crew safety override',
  protocol_override: 'Protocol exception',
  patient_deterioration: 'Patient deterioration en route',
  route_unresolved: 'Route unresolved',
  desk_unreachable: 'Receiving desk unreachable',
  timeout: 'Desk reply overdue',
  stale_data: 'Readiness data stale',
}

const RESOURCE_PATTERN = new RegExp(`\\b(${[...codes].sort((a, b) => b.length - a.length).join('|')})\\b`, 'g')
const EXCEPTION_PATTERN = new RegExp(`\\b(${Object.keys(EXCEPTION_LABELS).join('|')})\\b`, 'g')

export function humanizeHandoffReason(reason: string): string {
  const trimmed = reason.trim()
  if (Object.hasOwn(EXCEPTION_LABELS, trimmed)) return EXCEPTION_LABELS[trimmed]
  return humanizeText(trimmed.replace(/_/g, ' '))
}

export function formatAuditType(type: string): string {
  if (Object.hasOwn(AUDIT_TITLES, type)) return AUDIT_TITLES[type]
  return type
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
}

export function humanizeText(raw: string): string {
  if (!raw) return '—'
  let out = raw.replace(EXCEPTION_PATTERN, (m) => EXCEPTION_LABELS[m] ?? m)
  // Strip verbose en-GB date prefix and seconds on simulated same-day IST timestamps (e.g. "18/12/2026, 17:16:00 IST" -> "17:16 IST")
  out = out.replace(/\b\d{1,2}\/\d{1,2}\/\d{4},\s*(\d{2}:\d{2})(?::\d{2})?(\s*IST)\b/g, '$1$2')
  // Humanize case IDs (aw01 -> AW01) and raw journey tokens
  out = out.replace(/\b(aw\d+)\b/gi, (m) => m.toUpperCase())
  out = out.replace(/\benroute\b/gi, 'en route')
  // Replace raw single-letter node arrows like "K → J → B" or "J → L → B" with place names
  out = out.replace(/\b([KJLABCD])(?:\s*→\s*([KJLABCD]))+/g, (seg) =>
    seg
      .split(/\s*→\s*/)
      .map((id) => (nodes[id]?.label ?? id).replace(/^[A-D] · /, ''))
      .join(' → '),
  )
  out = out.replace(RESOURCE_PATTERN, (m) => resourceShort(m))
  // Avoid awkward lowercasing after colon/period or snake_case remnants in known tokens
  out = out.replace(/\bwide_bore\b/gi, resourceShort('wideBore'))
  out = out.replace(/\bno open route\b/gi, 'No open route available')
  out = out.replace(/\s+/g, ' ').trim()
  return out.replace(/^\w/, (c) => c.toUpperCase())
}

type Category =
  | 'All'
  | 'Dispatch'
  | 'Hospital'
  | 'Movement'
  | 'Claims'
  | 'Disruption'
  | 'Exceptions'
  | 'Handoff'

type Stage =
  | 'Coordination'
  | 'Movement'
  | 'Hospital response'
  | 'Disruption'
  | 'Claims'
  | 'Exceptions'
  | 'Handoff'
  | 'Sync'

const CATEGORIES: Category[] = [
  'All',
  'Dispatch',
  'Hospital',
  'Movement',
  'Claims',
  'Disruption',
  'Exceptions',
  'Handoff',
]

const STAGE_ORDER: Stage[] = [
  'Coordination',
  'Hospital response',
  'Movement',
  'Disruption',
  'Claims',
  'Exceptions',
  'Handoff',
  'Sync',
]

function classifyAudit(h: Audit): { stage: Stage; category: Exclude<Category, 'All'> } {
  const t = h.type
  const reasonLower = (h.reason ?? '').toLowerCase()
  if (['handoff', 'cancel'].includes(t)) return { stage: 'Handoff', category: 'Handoff' }
  if (
    ['refuse', 'timeout', 'expire', 'expired', 'exception'].includes(t) ||
    reasonLower.includes('exception') ||
    reasonLower.includes('no_desk_acceptance')
  ) {
    return { stage: 'Exceptions', category: 'Exceptions' }
  }
  if (['flood', 'road', 'peak'].includes(t)) return { stage: 'Disruption', category: 'Disruption' }
  if (['position', 'jump', 'travel', 'arrive', 'eta'].includes(t)) {
    return { stage: 'Movement', category: 'Movement' }
  }
  if (['claim', 'release'].includes(t) || reasonLower.includes('claim') || reasonLower.includes('reserv')) {
    return { stage: 'Claims', category: 'Claims' }
  }
  if (['ack', 'accept', 'decline', 'extension_declined', 'withdraw', 'readiness'].includes(t)) {
    return { stage: 'Hospital response', category: 'Hospital' }
  }
  if (['sync', 'advance', 'reset'].includes(t)) return { stage: 'Sync', category: 'Dispatch' }
  return { stage: 'Coordination', category: 'Dispatch' }
}

const CLAIM_META: Record<Claim['status'], { label: string; cls: string; icon: string }> = {
  active: { label: 'ACTIVE', cls: 'ia-band-ok', icon: '✓' },
  consumed: { label: 'CONSUMED', cls: 'ia-band-muted', icon: '●' },
  released: { label: 'RELEASED', cls: 'ia-band-warn', icon: '○' },
}

export function AuditTimeline({
  history = [],
  claims = [],
  now,
  defaultTab = 'timeline',
}: {
  history?: Audit[]
  claims?: Claim[]
  now?: number
  defaultTab?: 'timeline' | 'claims'
}) {
  const [tab, setTab] = useState<'timeline' | 'claims'>(defaultTab)
  const [category, setCategory] = useState<Category>('All')
  const [query, setQuery] = useState('')

  const activeClaimsCount = useMemo(
    () => claims.filter((c) => c.status === 'active').length,
    [claims],
  )
  const consumedClaimsCount = useMemo(
    () => claims.filter((c) => c.status === 'consumed').length,
    [claims],
  )
  const releasedClaimsCount = useMemo(
    () => claims.filter((c) => c.status === 'released').length,
    [claims],
  )

  const classified = useMemo(
    () =>
      history.map((entry, idx) => ({
        entry,
        idx,
        ...classifyAudit(entry),
        title: formatAuditType(entry.type),
        summary: humanizeText(entry.reason),
      })),
    [history],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return classified.filter((item) => {
      if (category !== 'All' && item.category !== category) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.entry.role.toLowerCase().includes(q) ||
        item.stage.toLowerCase().includes(q) ||
        `v${item.entry.version}`.includes(q)
      )
    })
  }, [classified, category, query])

  const grouped = useMemo(() => {
    const map = new Map<Stage, typeof filtered>()
    for (const item of filtered) {
      const list = map.get(item.stage) ?? []
      list.push(item)
      map.set(item.stage, list)
    }
    return STAGE_ORDER.filter((s) => (map.get(s)?.length ?? 0) > 0).map((stage) => ({
      stage,
      items: map.get(stage)!,
    }))
  }, [filtered])

  const categoryCounts = useMemo(() => {
    const counts: Record<Category, number> = {
      All: classified.length,
      Dispatch: 0,
      Hospital: 0,
      Movement: 0,
      Claims: 0,
      Disruption: 0,
      Exceptions: 0,
      Handoff: 0,
    }
    for (const item of classified) counts[item.category] += 1
    return counts
  }, [classified])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top tab bar */}
      <div
        role="tablist"
        aria-label="Audit and claims view"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          borderBottom: '1px solid var(--border)',
          paddingBottom: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'timeline'}
            className={'ia-btn-sm' + (tab === 'timeline' ? ' is-active' : '')}
            onClick={() => setTab('timeline')}
          >
            Event timeline ({history.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'claims'}
            className={'ia-btn-sm' + (tab === 'claims' ? ' is-active' : '')}
            onClick={() => setTab('claims')}
          >
            Claims inspector ({activeClaimsCount} active · {claims.length} total)
          </button>
        </div>
        {tab === 'timeline' && (
          <input
            aria-label="Search timeline events"
            placeholder="Filter events…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ minHeight: 30, padding: '4px 9px', fontSize: 12.5, width: 190 }}
          />
        )}
      </div>

      {tab === 'timeline' && (
        <>
          {/* Category filter pills */}
          <div
            role="group"
            aria-label="Filter events by category"
            style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={'ia-btn-sm' + (category === cat ? ' is-active' : '')}
                onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
              >
                {cat} ({categoryCounts[cat]})
              </button>
            ))}
          </div>

          {grouped.length === 0 ? (
            <p className="ia-muted" style={{ padding: '12px 4px' }}>
              No audit events match the selected filter.
            </p>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                maxHeight: 380,
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {grouped.map(({ stage, items }) => (
                <section key={stage} aria-label={`${stage} events`}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                    }}
                  >
                    <h3
                      style={{
                        fontSize: 11.5,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--muted)',
                      }}
                    >
                      {stage}
                    </h3>
                    <span className="ia-chip ia-chip-neutral">{items.length}</span>
                  </div>

                  <ol
                    style={{
                      listStyle: 'none',
                      margin: 0,
                      padding: '0 0 0 12px',
                      borderLeft: '2px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {items.map(({ entry, idx, title, summary }) => (
                      <li
                        key={`${entry.key}-${idx}`}
                        style={{
                          background: 'var(--canvas)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          padding: '8px 10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13, color: 'var(--forest)' }}>{title}</strong>
                            <span className="ia-chip ia-chip-tier">{ROLE_LABELS[entry.role] ?? entry.role}</span>
                            <span className="ia-chip ia-chip-neutral">v{entry.version}</span>
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            {replyTime(entry.at)} IST
                          </span>
                        </div>
                        <p style={{ fontSize: 12.5, color: 'var(--graphite)' }}>{summary}</p>
                        <details style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                            Technical details
                          </summary>
                          <pre
                            style={{
                              margin: '6px 0 0',
                              padding: 8,
                              background: 'var(--surface)',
                              border: '1px solid var(--border)',
                              borderRadius: 6,
                              overflowX: 'auto',
                              fontSize: 11.5,
                              color: 'var(--graphite)',
                            }}
                          >
                            {JSON.stringify(
                              {
                                key: entry.key,
                                caseId: entry.caseId,
                                version: entry.version,
                                role: entry.role,
                                type: entry.type,
                                at: entry.at,
                                reason: entry.reason,
                              },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'claims' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className="ia-band ia-band-ok">Active · {activeClaimsCount}</span>
            <span className="ia-band ia-band-muted">Consumed · {consumedClaimsCount}</span>
            <span className="ia-band ia-band-warn">Released · {releasedClaimsCount}</span>
            <span className="ia-muted" style={{ marginLeft: 'auto' }}>
              Claims prevent double-booking gross hospital capacity across concurrent cases.
            </span>
          </div>

          {claims.length === 0 ? (
            <div
              style={{
                background: 'var(--canvas)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: 14,
              }}
            >
              <p className="ia-muted">No resource claims have been recorded for this case yet.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 12.5,
                  background: 'var(--surface)',
                }}
              >
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                    <th style={{ padding: '7px 10px', color: 'var(--muted)' }}>Resource</th>
                    <th style={{ padding: '7px 10px', color: 'var(--muted)' }}>Facility</th>
                    <th style={{ padding: '7px 10px', color: 'var(--muted)' }}>Case</th>
                    <th style={{ padding: '7px 10px', color: 'var(--muted)' }}>Expires (IST)</th>
                    <th style={{ padding: '7px 10px', color: 'var(--muted)' }}>Lifecycle</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map((c, idx) => {
                    const meta = CLAIM_META[c.status] ?? CLAIM_META.released
                    const remainingMin =
                      c.status === 'active' && now != null ? Math.round((c.until - now) / MIN) : null
                    return (
                      <tr
                        key={`${c.caseId}-${c.facility}-${c.resource}-${c.until}-${idx}`}
                        style={{ borderBottom: '1px solid var(--border)' }}
                      >
                        <td style={{ padding: '8px 10px' }}>
                          <strong>{resourceLabel(c.resource)}</strong>
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          {nodes[c.facility]?.label ?? `Facility ${c.facility}`}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <span className="ia-chip ia-chip-neutral">{c.caseId.toUpperCase()}</span>
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <strong>{time(c.until)}</strong>
                          {remainingMin != null && (
                            <span
                              className="ia-muted"
                              style={{ marginLeft: 6, fontSize: 11.5 }}
                            >
                              {remainingMin >= 0 ? `(${remainingMin}m left)` : `(${Math.abs(remainingMin)}m overdue)`}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <span className={`ia-band ${meta.cls}`}>
                            <span aria-hidden="true">{meta.icon}</span> {meta.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
