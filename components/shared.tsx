import type { Command, Option, Role, Family } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { nodes } from '../src/roads.ts'
import { MIN } from '../src/domain.ts'

export type Send = (fields: Pick<Command, 'type'> & Partial<Command>) => void
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export const time = (t?: number | null) => (t == null ? '—' : clock.format(t))
const secondsClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
export const replyTime = (t: number) => secondsClock.format(t)
export const eta = (o?: Pick<Option, 'earliest' | 'latest'>) =>
  o?.latest == null ? 'No route' : time(o.earliest) + '–' + time(o.latest)

export const roles: Record<Role, string> = {
  dispatch: 'Dispatch',
  desk: 'Hospital desk',
  crew: 'Clinical crew',
  driver: 'Driver',
  simulation: 'Simulation',
}
export const JOURNEY_LABELS: Record<View['journey'], string> = {
  open: 'Coordinating',
  enroute: 'En route',
  arrived: 'Arrived',
  handoff: 'Handed over',
  cancelled: 'Cancelled',
}
const icons: Record<Role, string> = {
  dispatch: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  desk: 'M5 21V3h14v18M2 21h20 M10 21v-5h4v5 M10 9h4m-2-2v4',
  crew: 'M9 7V4h6v3 M3 7h18v13H3z M9 13.5h6 M12 10.5v6',
  driver: 'M12 2l9 19-9-5-9 5z',
  simulation: 'M3 6h4m4 0h10 M3 12h10m4 0h4 M3 18h4m4 0h10 M7 4h4v4H7z M13 10h4v4h-4z M7 16h4v4H7z',
}

// Keep all 5 workspaces pinned in consistent order so switching roles in the demo never jumps or hides icons.
// Data isolation is strictly enforced server-side by /api role projections.
const ALL_ROLES: Role[] = ['dispatch', 'desk', 'crew', 'driver', 'simulation']

export function computeAcceptUntil(v: View, facility: string): number {
  const isReconfirm = v.alert?.status === 'reconfirm'
  if (v.eta && v.eta[1] != null) {
    if (isReconfirm) {
      return Math.max(v.alert?.until ?? 0, v.eta[1] + 2 * MIN)
    }
    const pad = facility === 'C' && v.eta[1] - v.now <= 14 * MIN ? 7 * MIN : 3 * MIN
    return v.eta[1] + pad
  }
  return v.now + 16 * MIN
}

export const roleUrl = (role: Role, id: string, facility?: string) =>
  '?' +
  new URLSearchParams({ role, caseId: id, ...(role === 'desk' ? { facility: facility || 'B' } : {}) })

export function Nav({ role, id, destination }: { role: Role; id: string; destination?: string | null }) {
  return (
    <aside className="ia-rail" aria-label="Workspace navigation">
      <a className="ia-rail-brand" href="/" title="Arrival Window home" aria-label="Arrival Window home">
        <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#237B57" />
          <path fill="none" stroke="white" strokeWidth="2.8" d="M16 6v20M6 16h20" />
          <path fill="#123B3A" d="M13 13h6v6h-6z" />
        </svg>
        <span className="ia-rail-label">Home</span>
      </a>
      <nav aria-label="Simulator roles">
        {ALL_ROLES.map((key) => {
          const isCurrent = key === role
          return (
            <a
              key={key}
              aria-current={isCurrent ? 'page' : undefined}
              href={roleUrl(key, id, destination ?? undefined)}
              title={`${roles[key]}${isCurrent ? ' (current workspace)' : ''}`}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d={icons[key]} />
              </svg>
              <span className="ia-rail-label">{roles[key]}</span>
            </a>
          )
        })}
      </nav>
      <div className="ia-rail-foot">
        <a href="/#seats" title="Switch demo role">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span className="ia-rail-label">Roles</span>
        </a>
      </div>
    </aside>
  )
}

const familyStatusMeta: Record<string, { icon: string; text: string; cls: string }> = {
  open: { icon: '○', text: 'Coordinating destination', cls: 'ia-band-muted' },
  enroute: { icon: '●', text: 'On the way', cls: 'ia-band-ok' },
  under_review: { icon: '◐', text: 'Destination under review', cls: 'ia-band-warn' },
  arrived: { icon: '✓', text: 'Arrived at hospital', cls: 'ia-band-ok' },
  handoff: { icon: '✓', text: 'Handed over to hospital team', cls: 'ia-band-ok' },
  cancelled: { icon: '■', text: 'Transfer closed', cls: 'ia-band-muted' },
}

export function FamilyPanel({
  f,
  error,
  stale = false,
}: {
  f: Family | null
  error?: string
  stale?: boolean
}) {
  const steps = ['Approved', 'On the way', 'Arrived', 'Handed over']
  const doneIndex = !f
    ? -1
    : f.status === 'cancelled'
      ? -1
      : f.status === 'handoff'
        ? 3
        : f.status === 'arrived'
          ? 2
          : f.status === 'enroute' || f.status === 'under_review'
            ? 1
            : 0
  const meta = f ? familyStatusMeta[f.status] ?? familyStatusMeta.open : familyStatusMeta.open
  const isUnderReview = f?.status === 'under_review'
  const isCancelled = f?.status === 'cancelled'

  return (
    <main className="ia-family-shell" style={{ position: 'relative', overflow: 'hidden' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        <img
          src="/assets/family-plate.webp"
          alt=""
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.22,
            filter: 'saturate(0.85)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(246, 245, 240, 0.72) 0%, rgba(246, 245, 240, 0.58) 50%, rgba(246, 245, 240, 0.80) 100%)',
          }}
        />
      </div>
      <div className="ia-family-card" style={{ position: 'relative', zIndex: 1 }}>
        <div className="ia-family-brand">
          <span className="ia-family-brand-title">
            <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#123B3A" />
              <path fill="none" stroke="white" strokeWidth="2.8" d="M16 6v20M6 16h20" />
              <path fill="#237B57" d="M13 13h6v6h-6z" />
            </svg>
            <span>Arrival Window · Family update</span>
          </span>
          <span className="ia-chip ia-chip-neutral">Restricted view</span>
        </div>

        {error ? (
          <div className="ia-family-error" role="alert">
            <h1>Tracking link unavailable</h1>
            <p className="ia-text-bad">{error}</p>
            <p className="ia-muted">Contact the ambulance crew or dispatch if you need a fresh link.</p>
          </div>
        ) : !f ? (
          <p className="ia-muted">Loading update…</p>
        ) : (
          <>
            <div>
              <p className="ia-family-kicker">Approved destination</p>
              <h1>{f.destination ? nodes[f.destination]?.label ?? f.destination : 'Pending confirmation'}</h1>
            </div>

            <div className="ia-family-status">
              <span className={`ia-band ${meta.cls}`}>
                <span aria-hidden="true">{meta.icon}</span> {meta.text}
              </span>
              {isUnderReview && (
                <p className="ia-family-note is-warn" role="status">
                  Route or hospital commitment is being reconfirmed. We will update this screen as soon as dispatch confirms.
                </p>
              )}
              {isCancelled && (
                <p className="ia-family-note" role="status">
                  This transfer link has been closed. Contact dispatch for further information.
                </p>
              )}
            </div>

            <div className={'ia-family-eta' + (stale ? ' is-stale' : '') + (isUnderReview ? ' is-warn' : '')}>
              <small>
                {stale
                  ? 'Last known arrival window (offline / paused)'
                  : f.status === 'handoff'
                    ? 'Transfer status'
                    : isCancelled
                      ? 'Window closed'
                      : 'Estimated arrival window'}
              </small>
              <strong>
                {f.status === 'handoff'
                  ? 'Handed over to receiving team'
                  : isCancelled
                    ? 'No active arrival window'
                    : f.eta
                      ? `${time(f.eta[0])}–${time(f.eta[1])}`
                      : 'Being confirmed with receiving team'}
              </strong>
            </div>

            <ol className="ia-family-steps" aria-label="Transfer progress">
              {steps.map((label, idx) => {
                const isDone = idx <= doneIndex
                const isReviewStep = isUnderReview && idx === 1
                return (
                  <li
                    key={label}
                    className={(isDone ? 'is-done' : '') + (isReviewStep ? ' is-warn' : '')}
                    aria-current={idx === doneIndex ? 'step' : undefined}
                  >
                    <span className="ia-step-dot" aria-hidden="true" />
                    <span>{label}</span>
                  </li>
                )
              })}
            </ol>

            <div className="ia-family-meta">
              <span>Updated at {time(f.updatedAt)} IST (simulated)</span>
              <span>No exact coordinates or clinical details are shared on this link.</span>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
