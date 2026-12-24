'use client'

import { useState, type ReactNode } from 'react'
import {
  MIN,
  type Alert,
  type CoverageBand,
  type Decision,
  type Incident,
  type Option,
  type SourceTier,
} from '../src/domain.ts'
import { time, replyTime } from './shared'

const BAND_META: Record<CoverageBand, { icon: string; label: string; short: string; cls: string; tone: string }> = {
  COVERED: { icon: '✓', label: 'COVERED', short: 'Covered', cls: 'ia-band-ok', tone: 'is-ok' },
  TIGHT: { icon: '◐', label: 'TIGHT', short: 'Tight', cls: 'ia-band-warn', tone: 'is-warn' },
  BREACH: { icon: '▲', label: 'BREACH', short: 'Breach', cls: 'ia-band-bad', tone: 'is-bad' },
  UNCONFIRMED: { icon: '○', label: 'UNCONFIRMED', short: 'Unconfirmed', cls: 'ia-band-muted', tone: 'is-muted' },
  EXPIRED: { icon: '■', label: 'EXPIRED', short: 'Expired', cls: 'ia-band-bad', tone: 'is-bad' },
  DECLINED: { icon: '■', label: 'DECLINED', short: 'Declined', cls: 'ia-band-bad', tone: 'is-bad' },
  WITHDRAWN: { icon: '■', label: 'WITHDRAWN', short: 'Withdrawn', cls: 'ia-band-bad', tone: 'is-bad' },
  ROUTE_UNRESOLVED: { icon: '■', label: 'NO ROUTE', short: 'No route', cls: 'ia-band-bad', tone: 'is-bad' },
}

const SOURCE_LABEL: Record<SourceTier, string> = {
  desk: 'Desk-accepted',
  phone: 'Phone-verified',
  feed: 'Feed / provisional',
  unknown: 'Unverified',
}

export function coverageBadge(coverage: CoverageBand) {
  const m = BAND_META[coverage] ?? BAND_META.UNCONFIRMED
  return { icon: m.icon, label: m.label, cls: m.cls }
}

export function formatMargin(margin: number | null | undefined): string {
  if (margin == null) return '—'
  if (margin > 0) return `+${margin} min`
  if (margin < 0) return `−${Math.abs(margin)} min`
  return '0 min'
}

function roundDown5Min(t: number): number {
  return Math.floor(t / (5 * MIN)) * (5 * MIN)
}

function roundUp5Min(t: number): number {
  return Math.ceil(t / (5 * MIN)) * (5 * MIN)
}

function shortUnavailableTag(opt: Option): string {
  const reasons = opt.reasons ?? []
  const problemReasons = reasons.filter((r) => !/×\s*\d+/.test(r))
  const has = (re: RegExp, list = reasons) => list.some((r) => re.test(r))
  const capLabel = (text: string): string | null => {
    if (/neurosurg/i.test(text)) return 'No neuro'
    if (/stroke/i.test(text)) return 'No stroke'
    if (/ct\b/i.test(text)) return 'No CT'
    if (/mri\b/i.test(text)) return 'No MRI'
    if (/icu\b/i.test(text)) return 'No ICU'
    if (/blood/i.test(text)) return 'No blood'
    if (/theatre/i.test(text)) return 'No theatre'
    if (/ventilator/i.test(text)) return 'No vent'
    return null
  }

  if (has(/excluded/i)) return 'Excluded'
  if (has(/declined/i)) return 'Declined'
  if (has(/withdrawn/i)) return 'Withdrawn'
  if (has(/expired/i)) return 'Expired'
  if (has(/slot unavailable|no slot/i)) return 'No slot'

  const capMissing = reasons.find((r) => /capability missing/i.test(r))
  if (capMissing) return capLabel(capMissing) ?? 'No cap'

  if (has(/coverage ends|too late/i)) return 'Late'
  if (has(/stale/i)) return 'Stale'

  for (const r of problemReasons) {
    const label = capLabel(r)
    if (label) return label
  }

  if (
    !opt.route ||
    opt.earliest == null ||
    opt.latest == null ||
    has(/no open route|no route|road/i, problemReasons)
  ) {
    return 'No route'
  }
  if (opt.status === 'unverified') return 'Unverified'
  return 'Unavailable'
}

function formatRelRange(now: number, earliest: number, latest: number): string {
  const eMin = Math.max(0, Math.round((earliest - now) / MIN))
  const lMin = Math.max(eMin, Math.round((latest - now) / MIN))
  return eMin === lMin ? `${eMin}m` : `${eMin}–${lMin}m`
}

function sortComparisonOptions(options: Option[]): Option[] {
  const rank = (s: Option['status']) => (s === 'qualified' ? 0 : s === 'unverified' ? 1 : 2)
  return [...options].sort((a, b) => {
    const rDiff = rank(a.status) - rank(b.status)
    if (rDiff !== 0) return rDiff
    const aL = a.latest ?? Number.POSITIVE_INFINITY
    const bL = b.latest ?? Number.POSITIVE_INFINITY
    if (aL !== bL) return aL - bL
    const aE = a.earliest ?? Number.POSITIVE_INFINITY
    const bE = b.earliest ?? Number.POSITIVE_INFINITY
    if (aE !== bE) return aE - bE
    return a.id.localeCompare(b.id)
  })
}

export function WindowBar({
  now,
  destination,
  journey,
  alert,
  windowState,
  earliest,
  latest,
  options,
  illustrative = false,
  compact = false,
  primaryAction,
  secondaryAction,
}: {
  now: number
  destination: string | null
  journey: Incident['journey']
  alert?: Alert | null
  windowState?: Decision['window']
  earliest?: number | null
  latest?: number | null
  options?: Decision['options']
  illustrative?: boolean
  compact?: boolean
  primaryAction?: ReactNode
  secondaryAction?: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)
  const w = windowState
  const isHandedOver = journey === 'handoff'
  const isCancelled = journey === 'cancelled'
  const isClosed = isHandedOver || isCancelled

  const band = isHandedOver
    ? { icon: '✓', label: 'HANDED OVER', short: 'Handed over', cls: 'ia-band-ok', tone: 'is-ok' }
    : isCancelled
      ? { icon: '■', label: 'CANCELLED', short: 'Cancelled', cls: 'ia-band-muted', tone: 'is-muted' }
      : w
        ? BAND_META[w.coverage] ?? BAND_META.UNCONFIRMED
        : BAND_META.UNCONFIRMED

  const marginText = isHandedOver ? 'Done' : isCancelled ? '—' : formatMargin(w?.margin)

  let marginSub = 'Unconfirmed'
  let marginHint: string | null = null
  if (isHandedOver) {
    marginSub = 'Transfer complete'
  } else if (isCancelled) {
    marginSub = 'Transfer cancelled'
  } else if (w?.margin != null) {
    marginSub = `${marginText} · ${band.short}`
    if (w.minExtensionMin != null && w.minExtensionMin > 0 && w.suggestedThrough) {
      // N-01: the extension delta must be measured against the same target the CTA sends.
      const totalExt =
        w.deadline != null ? Math.ceil((w.suggestedThrough - w.deadline) / MIN) : null
      const minTarget = w.deadline != null ? time(w.deadline + w.minExtensionMin * MIN) : null
      const extendLabel =
        totalExt != null && totalExt > 0
          ? `Suggest ${time(w.suggestedThrough)} (+${totalExt}m)`
          : `Suggest ${time(w.suggestedThrough)}`
      marginHint =
        minTarget
          ? `Min +${w.minExtensionMin}m (${minTarget}) · ${extendLabel}`
          : extendLabel
    } else if (w.coverage === 'TIGHT') {
      marginHint = 'Buffer under 3 min'
    } else if (w.coverage === 'BREACH') {
      marginHint = w.action || 'Reconfirm window'
    }
  } else {
    marginSub = w ? band.short : 'Unconfirmed'
    if (w?.missingReason) {
      marginHint = w.missingReason
    } else if (w?.action) {
      marginHint = w.action
    }
  }

  // D-08: Accurately distinguish Phone-verified attestation vs Desk-click Receipt
  const isPhone = alert?.sourceTier === 'phone' || w?.sourceTier === 'phone'
  const isReconfirm = alert?.status === 'reconfirm'
  const sentDone = Boolean(alert)
  const receiptDone = Boolean(
    alert &&
      !isPhone &&
      ['received', 'accepted', 'reconfirm', 'completed', 'declined', 'withdrawn', 'refused'].includes(
        alert.status,
      ),
  )
  const phoneVerifiedDone = Boolean(
    alert &&
      isPhone &&
      (Boolean(alert.attestation) || ['accepted', 'reconfirm', 'completed'].includes(alert.status)),
  )
  const acceptedDone = Boolean(alert && ['accepted', 'completed'].includes(alert.status))
  const arrivedDone = journey === 'arrived' || journey === 'handoff'
  const handoffDone = journey === 'handoff'

  const steps: Array<{
    label: string
    done: boolean
    pending?: boolean
    phone?: boolean
    title?: string
  }> = [
    { label: 'Sent', done: sentDone },
    isPhone
      ? {
          label: 'Phone-verified',
          done: phoneVerifiedDone,
          phone: true,
          title: 'Verified by dispatcher phone attestation rather than desk click receipt',
        }
      : { label: 'Receipt', done: receiptDone },
    {
      label: isReconfirm ? 'Reconfirm' : 'Accepted',
      done: acceptedDone,
      pending: isReconfirm,
      title: isReconfirm ? 'Commitment needs reconfirmation after state change' : undefined,
    },
    { label: 'Arrived', done: arrivedDone },
    { label: 'Handoff', done: handoffDone },
  ]

  // Integrated visual ETA-range vs Committed-through timeline geometry
  const hasEta = earliest != null && latest != null
  const showCompare = !hasEta && !isClosed && Boolean(options && options.length > 0)
  const sortedOptions = showCompare ? sortComparisonOptions(options!) : []
  const topQualified = sortedOptions.find((o) => o.status === 'qualified' && o.earliest != null && o.latest != null)
  const deadline = w?.deadline ?? null
  const suggested =
    w?.suggestedThrough != null && (deadline == null || w.suggestedThrough > deadline)
      ? w.suggestedThrough
      : null
  // N-01: label the suggested tick with its true distance from Committed through, not minExtensionMin.
  const suggestedExtMin =
    suggested != null && deadline != null ? Math.ceil((suggested - deadline) / MIN) : null

  const compareAnchors = showCompare
    ? sortedOptions.flatMap((o) => [o.earliest, o.latest]).filter((x): x is number => x != null)
    : []
  const anchors = showCompare
    ? [now, deadline, ...compareAnchors].filter((x): x is number => x != null)
    : [now, earliest, latest, deadline, suggested].filter((x): x is number => x != null)
  const rawMin = anchors.length > 0 ? Math.min(...anchors) : now
  const rawMax =
    anchors.length > 0
      ? Math.max(...anchors, ...(showCompare ? [now + 15 * MIN] : []))
      : now + 20 * MIN
  // Round to 5-minute grid with a minimum 25-minute span so ETA bands glide visibly on shift
  const domainStart = roundDown5Min(rawMin - MIN)
  const domainEnd = Math.max(domainStart + 25 * MIN, roundUp5Min(rawMax + 2 * MIN))
  const span = Math.max(MIN, domainEnd - domainStart)
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - domainStart) / span) * 100))

  const etaLeft = hasEta ? pct(earliest!) : 0
  const etaRight = hasEta ? pct(latest!) : 0
  const etaWidth = hasEta ? Math.max(2.5, etaRight - etaLeft) : 0
  const etaBgColor =
    band.tone === 'is-ok'
      ? '#237B57'
      : band.tone === 'is-warn'
        ? '#B7791F'
        : band.tone === 'is-bad'
          ? '#CF483D'
          : '#6B7F94'
  const deadlinePct = deadline != null ? pct(deadline) : null
  const nowPct = pct(now)
  const suggestPct = suggested != null ? pct(suggested) : null
  const hasOverflow = hasEta && deadline != null && latest! > deadline
  const overflowLeft = hasOverflow ? pct(Math.max(earliest!, deadline!)) : 0
  const overflowWidth = hasOverflow ? Math.max(0, etaRight - overflowLeft) : 0

  const midTick = Math.round((domainStart + domainEnd) / 2 / (5 * MIN)) * (5 * MIN)
  const midPct = pct(midTick)
  const showNowAxisLabel = compact
    ? nowPct >= 22 && nowPct <= 78
    : nowPct >= 14 && nowPct <= 86
  const showMidTick =
    !compact && (!showNowAxisLabel || Math.abs(midPct - nowPct) >= 18) && midPct >= 18 && midPct <= 82
  const deadlineTagAlign =
    deadlinePct != null && deadlinePct > 78
      ? 'is-right'
      : deadlinePct != null && deadlinePct < 22
        ? 'is-left'
        : ''

  return (
    <section
      className={
        'ia-window-bar' +
        (illustrative ? ' ia-window-illustrative' : '') +
        (compact ? ' ia-window-compact' : '') +
        (isClosed ? ' ia-window-closed' : '') +
        (collapsed ? ' is-collapsed' : '')
      }
      aria-label="Arrival Window commitment monitor"
      data-coverage={band.tone}
    >
      <div className="ia-window-top">
        <div className="ia-window-identity">
          <div className="ia-window-kicker-row">
            <span className="ia-window-kicker">
              {illustrative ? 'ILLUSTRATIVE WINDOW' : 'ARRIVAL WINDOW'}
              {destination ? ` · ${destination}` : ''}
            </span>
            {!illustrative && (
              <button
                type="button"
                className="ia-window-collapse-btn"
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Expand Arrival Window' : 'Collapse Arrival Window'}
                title={
                  collapsed
                    ? 'Expand Arrival Window timeline and milestones'
                    : 'Collapse Arrival Window timeline and milestones'
                }
                onClick={() => setCollapsed((c) => !c)}
              >
                {collapsed ? '▸ Show' : '▾ Hide'}
              </button>
            )}
          </div>
          <div className="ia-window-badges">
            <span className={`ia-band ${band.cls}`}>
              <span aria-hidden="true">{band.icon}</span> {band.label}
            </span>
            {w && !isClosed && (
              <span
                className={'ia-chip ia-chip-tier' + (isPhone ? ' ia-chip-phone' : '')}
                title="Commitment evidence tier"
              >
                {SOURCE_LABEL[w.sourceTier]}
              </span>
            )}
          </div>
        </div>

        <div className="ia-window-metrics">
          <div>
            <small>Now</small>
            <strong>{time(now)}</strong>
          </div>
          <div>
            <small>ETA range</small>
            <strong>{hasEta ? `${time(earliest)}–${time(latest)}` : '—'}</strong>
          </div>
          <div>
            <small>Committed through</small>
            <strong>{time(deadline)}</strong>
          </div>
          {!compact && (
            <div>
              <small>Reply by</small>
              <strong>{w?.responseDeadline ? replyTime(w.responseDeadline) : '—'}</strong>
            </div>
          )}
        </div>

        <div className="ia-window-margin-box">
          <strong className={`ia-margin-val ${band.cls}`} data-coverage={band.tone}>
            {marginText}
          </strong>
          <span className="ia-margin-sub">{marginSub}</span>
          {marginHint && !compact && <small className="ia-margin-hint">{marginHint}</small>}
        </div>
      </div>

      {/* Integrated animated ETA-range vs commitment-deadline timeline (or pre-approval ghost compare) */}
      {!collapsed &&
        (isClosed ? (
          <div className={'ia-window-closed-strip ' + band.tone} role="status">
            <span aria-hidden="true">{band.icon}</span>
            <span>
              {isHandedOver
                ? `Handover completed at ${destination ?? 'receiving hospital'}. Commitment window closed.`
                : 'Transfer cancelled. No active receiving commitment remains open.'}
            </span>
          </div>
        ) : showCompare ? (
          <div
            className="ia-window-timeline ia-window-compare"
            aria-label="Pre-approval candidate ETA comparison against simulated now"
          >
            <div className="ia-window-compare-head">
              <span className="ia-window-track-caption">
                {topQualified && topQualified.earliest != null && topQualified.latest != null
                  ? compact
                    ? `Options vs ${time(now)} · Top ${topQualified.id}`
                    : `Candidate ETAs vs Now (${time(now)}) · Leading: ${topQualified.id} (${formatRelRange(
                        now,
                        topQualified.earliest,
                        topQualified.latest,
                      )})`
                  : `Candidate ETAs vs Now (${time(now)})`}
              </span>
              {!compact && (
                <span className="ia-window-compare-legend" aria-hidden="true">
                  <span className="is-qualified">Qualified</span>
                  <span className="is-unverified">Unverified</span>
                  <span className="is-unavailable">Unavailable</span>
                </span>
              )}
            </div>

            <div className="ia-window-compare-list" role="list" aria-label="Candidate hospital windows">
              {sortedOptions.map((opt) => {
                const optHasEta = opt.earliest != null && opt.latest != null
                const isTop = Boolean(topQualified && opt.id === topQualified.id)
                const relRange = optHasEta ? formatRelRange(now, opt.earliest!, opt.latest!) : null
                const tag =
                  opt.status === 'qualified' && relRange
                    ? relRange
                    : opt.status === 'unverified'
                      ? relRange && !compact
                        ? `${relRange} · ${shortUnavailableTag(opt)}`
                        : shortUnavailableTag(opt)
                      : shortUnavailableTag(opt)
                const left = optHasEta ? pct(opt.earliest!) : 0
                const width = optHasEta ? Math.max(3, pct(opt.latest!) - left) : 0
                const throughPct =
                  opt.through != null && opt.through >= domainStart && opt.through <= domainEnd
                    ? pct(opt.through)
                    : null
                const statusCls =
                  opt.status === 'qualified'
                    ? 'is-qualified'
                    : opt.status === 'unverified'
                      ? 'is-unverified'
                      : 'is-unavailable'
                const tip = `${opt.id} (${opt.name}) — ${opt.status}${
                  optHasEta ? ` · ETA ${time(opt.earliest)}–${time(opt.latest)} (${relRange})` : ''
                }${opt.reasons.length ? ` · ${opt.reasons[0]}` : ''}`

                return (
                  <div
                    key={opt.id}
                    role="listitem"
                    className={`ia-window-compare-row ${statusCls}${isTop ? ' is-top' : ''}`}
                    title={tip}
                  >
                    <span className="ia-window-compare-label">
                      <span className={`ia-window-compare-dot ${statusCls}`} aria-hidden="true" />
                      <span className="ia-window-compare-text">
                        {opt.id} · {tag}
                      </span>
                    </span>
                    <div className="ia-window-compare-rail">
                      <div
                        className="ia-window-now-tick"
                        style={{ left: `${nowPct}%` }}
                        aria-hidden="true"
                      />
                      {optHasEta ? (
                        <div
                          className={`ia-window-compare-bar ${statusCls}${isTop ? ' is-top' : ''}`}
                          style={{ left: `${left}%`, width: `${width}%` }}
                          aria-hidden="true"
                        >
                          {!compact && opt.status === 'qualified' && width >= 11 && relRange && (
                            <span className="ia-window-compare-bar-text">{relRange}</span>
                          )}
                        </div>
                      ) : (
                        <span className={`ia-window-compare-empty ${statusCls}`} aria-hidden="true">
                          {shortUnavailableTag(opt)}
                        </span>
                      )}
                      {throughPct != null && (
                        <div
                          className={`ia-window-compare-through ${statusCls}`}
                          style={{ left: `${throughPct}%` }}
                          title={`Observed available through ${time(opt.through)}`}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="ia-window-compare-ticks-row" aria-hidden="true">
              <span />
              <div className="ia-window-track-ticks">
                <span className="ia-window-tick-start">{time(domainStart)}</span>
                {showNowAxisLabel && (
                  <span
                    className="ia-window-now-axis-label"
                    style={{ left: `${nowPct}%` }}
                  >
                    {!compact && <span className="ia-window-now-axis-text">Now </span>}
                    {time(now)}
                  </span>
                )}
                {showMidTick && (
                  <span className="ia-window-tick-mid" style={{ left: `${midPct}%` }}>
                    {time(midTick)}
                  </span>
                )}
                <span className="ia-window-tick-end">{time(domainEnd)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="ia-window-timeline"
            aria-label={
              hasEta && deadline != null
                ? `ETA ${time(earliest)} to ${time(latest)} against committed deadline ${time(deadline)}`
                : 'Arrival window timeline'
            }
          >
            <div className="ia-window-track-head">
              <span className="ia-window-track-caption">
                {hasEta ? `ETA ${time(earliest)}–${time(latest)}` : 'No active route ETA'}
              </span>
              {deadline != null && deadlinePct != null && (
                <span
                  className={`ia-window-deadline-tag ${band.tone} ${deadlineTagAlign}`}
                  style={{ left: `${deadlinePct}%` }}
                >
                  Until {time(deadline)}
                </span>
              )}
              {suggested != null && suggestPct != null && !compact && (
                <span
                  className="ia-window-suggest-tag"
                  style={{ left: `${suggestPct}%` }}
                  title={`Suggested through ${time(suggested)}${
                    suggestedExtMin != null ? ` (+${suggestedExtMin}m from committed)` : ''
                  }`}
                >
                  +{suggestedExtMin ?? w?.minExtensionMin ?? 0}m
                </span>
              )}
            </div>

            <div className="ia-window-track-rail">
              {/* Now hairline */}
              <div
                className="ia-window-now-tick"
                style={{ left: `${nowPct}%` }}
                title={`Simulated now: ${time(now)}`}
              />

              {/* ETA interval bar — smoothly transitions left/width on traffic or flood shifts */}
              {hasEta && (
                <div
                  className={`ia-window-eta-band ${band.tone}`}
                  style={{
                    left: `${etaLeft}%`,
                    width: `${etaWidth}%`,
                    backgroundColor: etaBgColor,
                  }}
                  title={`Projected ETA: ${time(earliest)}–${time(latest)}`}
                />
              )}

              {/* Overflow highlight when latest ETA pushes past commitment deadline */}
              {hasOverflow && overflowWidth > 0 && (
                <div
                  className="ia-window-eta-overflow"
                  style={{ left: `${overflowLeft}%`, width: `${overflowWidth}%` }}
                  aria-hidden="true"
                />
              )}

              {/* Suggested extension dashed marker */}
              {suggested != null && suggestPct != null && (
                <div
                  className="ia-window-suggest"
                  style={{ left: `${suggestPct}%` }}
                  title={`Suggested through ${time(suggested)}`}
                />
              )}

              {/* Committed-through vertical deadline needle */}
              {deadline != null && deadlinePct != null && (
                <div
                  className={`ia-window-deadline ${band.tone}`}
                  style={{ left: `${deadlinePct}%` }}
                  title={`Committed through ${time(deadline)}`}
                />
              )}
            </div>

            <div className="ia-window-track-ticks" aria-hidden="true">
              <span className="ia-window-tick-start">{time(domainStart)}</span>
              {showNowAxisLabel && (
                <span
                  className="ia-window-now-axis-label"
                  style={{ left: `${nowPct}%` }}
                >
                  {!compact && <span className="ia-window-now-axis-text">Now </span>}
                  {time(now)}
                </span>
              )}
              {showMidTick && (
                <span className="ia-window-tick-mid" style={{ left: `${midPct}%` }}>
                  {time(midTick)}
                </span>
              )}
              <span className="ia-window-tick-end">{time(domainEnd)}</span>
            </div>
          </div>
        ))}

      {!collapsed && (
        <div className="ia-window-bottom">
          <ol className="ia-step-strip" aria-label="Coordination milestones">
            {steps.map((s) => (
              <li
                key={s.label}
                className={
                  (s.done ? 'is-done' : '') +
                  (s.pending ? ' is-pending' : '') +
                  (s.phone ? ' is-phone' : '')
                }
                title={s.title}
              >
                <span className="ia-step-dot" aria-hidden="true" />
                <span>{s.label}</span>
              </li>
            ))}
          </ol>

          {(secondaryAction || primaryAction) && (
            <div className="ia-window-actions">
              {secondaryAction}
              {primaryAction}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
