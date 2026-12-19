'use client'

import { CheckCircle2, CircleDashed, Clock, ShieldCheck, WifiOff } from 'lucide-react'
import type { Family } from '../src/domain.ts'
import { nodes } from '../src/roads.ts'
import { Metric, Status, time } from './ui'

const STATUS_LABELS: Record<string, string> = {
  open: 'Assigning hospital',
  enroute: 'En route',
  under_review: 'Under review',
  arrived: 'Arrived',
  handoff: 'Handoff complete',
  cancelled: 'Cancelled',
  expired: 'Link expired',
  revoked: 'Link revoked',
}

function statusExplanation(status: string, hasDestination: boolean): string {
  switch (status) {
    case 'under_review':
      return 'The receiving hospital or arrival window is currently being reviewed with the hospital team. An updated arrival estimate will appear as soon as it is confirmed.'
    case 'arrived':
      return 'The ambulance has arrived at the receiving hospital.'
    case 'handoff':
      return 'The ambulance has arrived and completed care handoff with the hospital team.'
    case 'cancelled':
      return 'This transfer was cancelled. Please contact the care team for further information.'
    case 'expired':
    case 'revoked':
      return 'This family update link is no longer active. Please contact the care team if you need an updated link.'
    case 'open':
      return hasDestination
        ? 'A hospital has been selected and final confirmation is underway.'
        : 'The dispatch team is confirming the best receiving hospital.'
    default:
      return 'The ambulance is on its way to the approved hospital.'
  }
}

export function FamilyPanel({
  data,
  error,
  offline,
}: {
  data?: Family | null
  error?: string
  offline?: boolean
}) {
  if (error || !data || data.status === 'expired' || data.status === 'revoked') {
    const isRevoked = data?.status === 'revoked'
    return (
      <main className="family-shell">
        <div className="family-card" style={{ minWidth: 0 }}>
          <div className="family-brand" style={{ flexWrap: 'wrap' }}>
            <span className="family-badge">Arrival Window · Family Update</span>
            <Status tone="bad" label={isRevoked ? 'Link revoked' : 'Link unavailable'} />
          </div>
          <h1 style={{ fontSize: 20 }}>
            {isRevoked ? 'Tracking link revoked' : 'Tracking link expired or invalid'}
          </h1>
          <p className="subtext" style={{ overflowWrap: 'anywhere' }}>
            {error ||
              statusExplanation(data?.status ?? 'expired', false)}
          </p>
          <footer className="family-foot">
            Only destination, expected arrival window, status, and update time are ever shared on
            family links.
          </footer>
        </div>
      </main>
    )
  }

  // Strictly consume only the 4-field family privacy allowlist
  const { destination, eta, status, updatedAt } = data
  const etaRange = eta?.length === 2 ? `${time(eta[0])}–${time(eta[1])}` : null
  const isReview = status === 'under_review'
  const isDone = status === 'handoff'
  const isCancelled = status === 'cancelled'

  const steps = [
    { key: 'assigned', label: 'Hospital assigned', done: Boolean(destination), active: status === 'open' },
    {
      key: 'enroute',
      label: isReview ? 'Confirming arrival window' : 'Ambulance en route',
      done: ['enroute', 'under_review', 'arrived', 'handoff'].includes(status),
      active: status === 'enroute' || isReview,
    },
    {
      key: 'arrived',
      label: 'Arrived at hospital',
      done: ['arrived', 'handoff'].includes(status),
      active: status === 'arrived',
    },
    { key: 'handoff', label: 'Care handoff complete', done: isDone, active: isDone },
  ]

  return (
    <main className="family-shell">
      <div className="family-card" style={{ minWidth: 0 }}>
        <div className="family-brand" style={{ flexWrap: 'wrap' }}>
          <span className="family-badge">Arrival Window · Family Update</span>
          <Status
            tone={isDone ? 'ok' : isCancelled ? 'bad' : isReview ? 'warn' : 'info'}
            label={STATUS_LABELS[status] ?? status.replace('_', ' ')}
          />
        </div>

        {offline && (
          <div
            className="warning-banner"
            role="status"
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <WifiOff size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>Connection interrupted. Showing the last received update.</span>
          </div>
        )}

        <h1 style={{ fontSize: 22, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
          {destination
            ? nodes[destination]?.label ?? `Hospital ${destination}`
            : 'Hospital assignment pending'}
        </h1>

        <p className="subtext" style={{ overflowWrap: 'anywhere' }}>
          {statusExplanation(status, Boolean(destination))}
        </p>

        <div className="family-metrics">
          <Metric
            label="Expected arrival (IST)"
            size="lg"
            value={isDone ? 'Arrived' : isCancelled ? 'Cancelled' : etaRange ?? 'Being confirmed'}
            tone={isDone || etaRange ? 'ok' : isCancelled ? 'bad' : 'warn'}
          />
          <Metric label="Last update (IST)" value={time(updatedAt)} />
        </div>

        <ol className="family-progress" aria-label="Transfer progress">
          {steps.map((s) => (
            <li key={s.key} className={s.done ? 'is-done' : ''}>
              {s.done ? (
                <CheckCircle2
                  size={16}
                  aria-hidden="true"
                  color={s.active && isReview ? '#b45309' : '#087f82'}
                  style={{ flexShrink: 0 }}
                />
              ) : s.active ? (
                <Clock size={16} aria-hidden="true" color="#0369a1" style={{ flexShrink: 0 }} />
              ) : (
                <CircleDashed size={16} aria-hidden="true" color="#94a3b8" style={{ flexShrink: 0 }} />
              )}
              <span>{s.label}</span>
            </li>
          ))}
        </ol>

        <footer className="family-foot" style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <ShieldCheck size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Synthetic Mumbai demonstration · Only destination, ETA, status, and update time are
            shared. No patient identifiers or live telemetry.
          </span>
        </footer>
      </div>
    </main>
  )
}
