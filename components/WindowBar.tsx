'use client'

import type { ReactNode } from 'react'
import { MIN, type Alert, type CoverageBand, type Decision, type Incident, type SourceTier } from '../src/domain.ts'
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

export function WindowBar({
  now,
  destination,
  journey,
  alert,
  windowState,
  earliest,
  latest,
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
  illustrative?: boolean
  compact?: boolean
  primaryAction?: ReactNode
  secondaryAction?: ReactNode
}) {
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
          ? `Extend +${totalExt}m → ${time(w.suggestedThrough)}`
          : `Suggest ${time(w.suggestedThrough)}`
      marginHint =
        totalExt != null && totalExt > 0 && minTarget
          ? `${extendLabel} · Min +${w.minExtensionMin}m (${minTarget})`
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
  const deadline = w?.deadline ?? null
  const suggested =
    w?.suggestedThrough != null && (deadline == null || w.suggestedThrough > deadline)
      ? w.suggestedThrough
      : null
  // N-01: label the suggested tick with its true distance from Committed through, not minExtensionMin.
  const suggestedExtMin =
    suggested != null && deadline != null ? Math.ceil((suggested - deadline) / MIN) : null

  const anchors = [now, earliest, latest, deadline, suggested].filter((x): x is number => x != null)
  const rawMin = anchors.length > 0 ? Math.min(...anchors) : now
  const rawMax = anchors.length > 0 ? Math.max(...anchors) : now + 20 * MIN
  // Round to 5-minute grid with a minimum 25-minute span so ETA bands glide visibly on shift
  const domainStart = roundDown5Min(rawMin - MIN)
  const domainEnd = Math.max(domainStart + 25 * MIN, roundUp5Min(rawMax + 2 * MIN))
  const span = Math.max(MIN, domainEnd - domainStart)
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - domainStart) / span) * 100))

  const etaLeft = hasEta ? pct(earliest!) : 0
  const etaRight = hasEta ? pct(latest!) : 0
  const etaWidth = hasEta ? Math.max(2.5, etaRight - etaLeft) : 0
  const deadlinePct = deadline != null ? pct(deadline) : null
  const nowPct = pct(now)
  const suggestPct = suggested != null ? pct(suggested) : null
  const hasOverflow = hasEta && deadline != null && latest! > deadline
  const overflowLeft = hasOverflow ? pct(Math.max(earliest!, deadline!)) : 0
  const overflowWidth = hasOverflow ? Math.max(0, etaRight - overflowLeft) : 0

  const midTick = Math.round((domainStart + domainEnd) / 2 / (5 * MIN)) * (5 * MIN)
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
        (isClosed ? ' ia-window-closed' : '')
      }
      aria-label="Arrival Window commitment monitor"
    >
      <div className="ia-window-top">
        <div className="ia-window-identity">
          <div className="ia-window-kicker-row">
            <span className="ia-window-kicker">
              {illustrative ? 'ILLUSTRATIVE WINDOW' : 'ARRIVAL WINDOW'}
              {destination ? ` · ${destination}` : ''}
            </span>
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
          <strong className={`ia-margin-val ${band.cls}`}>{marginText}</strong>
          <span className="ia-margin-sub">{marginSub}</span>
          {marginHint && !compact && <small className="ia-margin-hint">{marginHint}</small>}
        </div>
      </div>

      {/* Integrated animated ETA-range vs commitment-deadline timeline */}
      {isClosed ? (
        <div className={'ia-window-closed-strip ' + band.tone} role="status">
          <span aria-hidden="true">{band.icon}</span>
          <span>
            {isHandedOver
              ? `Handover completed at ${destination ?? 'receiving hospital'}. Commitment window closed.`
              : 'Transfer cancelled. No active receiving commitment remains open.'}
          </span>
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
                  backgroundColor:
                    band.tone === 'is-ok'
                      ? '#237B57'
                      : band.tone === 'is-warn'
                        ? '#B7791F'
                        : band.tone === 'is-bad'
                          ? '#CF483D'
                          : '#6B7F94',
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
            <span>{time(domainStart)}</span>
            {!compact && <span>{time(midTick)}</span>}
            <span>{time(domainEnd)}</span>
          </div>
        </div>
      )}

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
    </section>
  )
}
