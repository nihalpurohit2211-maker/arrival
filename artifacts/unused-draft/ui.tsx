'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, CheckCircle2, ChevronUp, CircleDashed, Info, XCircle } from 'lucide-react'
import { MIN, type Alert, type Decision, type Incident, type Option } from '../src/domain.ts'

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

export const eta = (o?: Pick<Option, 'earliest' | 'latest'> | null) =>
  o?.latest == null ? 'No route' : `${time(o.earliest)}–${time(o.latest)}`

export const ageMinutes = (now: number, at?: number | null) =>
  at == null ? null : Math.max(0, Math.round((now - at) / MIN))

export type StatusTone = 'ok' | 'info' | 'warn' | 'bad' | 'muted'

const STATUS_ICONS: Record<StatusTone, LucideIcon> = {
  ok: CheckCircle2,
  info: Info,
  warn: AlertTriangle,
  bad: XCircle,
  muted: CircleDashed,
}

export function Status({
  tone = 'muted',
  label,
  title,
}: {
  tone?: StatusTone
  label: string
  title?: string
}) {
  const Icon = STATUS_ICONS[tone]
  return (
    <span className={`ui-status ui-status-${tone}`} title={title}>
      <span aria-hidden="true" className="ui-status-icon">
        <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span>{label}</span>
    </span>
  )
}

export function windowTone(status: Decision['window']['status']): StatusTone {
  if (status === 'confirmed') return 'ok'
  if (status === 'provisional') return 'info'
  if (status === 'reconfirm') return 'warn'
  if (status === 'expired' || status === 'withdrawn' || status === 'declined' || status === 'no_route')
    return 'bad'
  return 'muted'
}

export function SourceAge({
  source,
  observedAt,
  now,
  freshUntil,
}: {
  source?: string | null
  observedAt?: number | null
  now: number
  freshUntil?: number | null
}) {
  const age = ageMinutes(now, observedAt)
  const stale = freshUntil != null && now >= freshUntil
  return (
    <span className={`ui-source-age${stale ? ' is-stale' : ''}`}>
      <span>{source ?? 'unknown'}</span>
      {age != null && <span> · {age}m ago</span>}
      {stale && <span> · stale</span>}
    </span>
  )
}

export function Metric({
  label,
  value,
  sub,
  tone,
  size = 'default',
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  tone?: StatusTone
  size?: 'default' | 'lg'
}) {
  return (
    <div
      className={`ui-metric${tone ? ` ui-metric-${tone}` : ''}${size === 'lg' ? ' ui-metric-lg' : ''}`}
    >
      <span className="ui-metric-label">{label}</span>
      <strong className="ui-metric-value">{value}</strong>
      {sub && <span className="ui-metric-sub">{sub}</span>}
    </div>
  )
}

export function ActionBar({ children }: { children: ReactNode }) {
  return <div className="ui-action-bar">{children}</div>
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ui-empty">
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  )
}

export function ErrorState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ui-error" role="alert">
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  )
}

const CONFLICT_EXPLANATIONS: Record<string, { title: string; detail: string }> = {
  VERSION_CONFLICT: {
    title: 'Case state changed (VERSION_CONFLICT)',
    detail:
      'Another update advanced the case version before this action was applied. Review the refreshed state before deciding.',
  },
  EPOCH_CONFLICT: {
    title: 'Simulation reset occurred (EPOCH_CONFLICT)',
    detail:
      'The simulation was reset to a new epoch. Review the current case state before submitting a new decision.',
  },
  KEY_CONFLICT: {
    title: 'Duplicate command key (KEY_CONFLICT)',
    detail:
      'This command key was already used for a different request. Review the refreshed state and submit a fresh decision if still needed.',
  },
  STALE_ALERT: {
    title: 'Alert is no longer active (STALE_ALERT)',
    detail:
      'This alert was superseded, expired, or already resolved. Review the latest alert status before deciding.',
  },
  INVALID_TRANSITION: {
    title: 'Action not valid in current state (INVALID_TRANSITION)',
    detail:
      'The case or alert moved to a state where this action is no longer allowed. Review the refreshed state before deciding.',
  },
  NOT_QUALIFIED: {
    title: 'Facility no longer qualified (NOT_QUALIFIED)',
    detail:
      'Facility capabilities, readiness freshness, or route eligibility no longer meet the required resources. Review the refreshed options before deciding.',
  },
  CAPACITY_OR_COVERAGE: {
    title: 'Insufficient capacity or coverage window (CAPACITY_OR_COVERAGE)',
    detail:
      'Available resource counts or coverage horizon do not cover the requested window. Review readiness and arrival window before deciding.',
  },
}

export function ConflictNotice({ writeError }: { writeError?: string }) {
  if (!writeError) return null
  const code = Object.keys(CONFLICT_EXPLANATIONS).find((k) => writeError.includes(k))
  const info = code ? CONFLICT_EXPLANATIONS[code] : null
  return (
    <ErrorState
      title={info ? info.title : 'Action requires review'}
      detail={info ? info.detail : `${writeError} Review the refreshed state before deciding.`}
    />
  )
}

export function DataTable({
  headers,
  rows,
  empty,
}: {
  headers: string[]
  rows: ReactNode[][]
  empty?: string
}) {
  if (!rows.length) {
    return <EmptyState title="No records" detail={empty ?? 'No entries in this view.'} />
  }
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MapLegend({ hasPreview }: { hasPreview?: boolean }) {
  return (
    <div className="ui-legend" aria-label="Map legend">
      <span>
        <i className="leg-line leg-active" /> Active route
      </span>
      {hasPreview && (
        <span>
          <i className="leg-line leg-preview" /> Previewed alternative
        </span>
      )}
      <span>
        <i className="leg-line leg-closed" /> Flooded / closed
      </span>
      <span>
        <i className="leg-dot leg-pos" /> Reported position
      </span>
      <span>
        <i className="leg-dot leg-hosp" /> Synthetic facility
      </span>
    </div>
  )
}

export function Timeline({
  now,
  current,
  window: w,
  alert,
  journey,
  previousEta,
}: {
  now: number
  current?: Option
  window: Decision['window']
  alert?: Alert | null
  journey?: Incident['journey']
  previousEta?: [number, number] | null
}) {
  const { earliest, latest, handoff } = current ?? {}
  const d = w.deadline
  const margin = w.margin
  const times = [now]
  if (earliest != null) times.push(earliest)
  if (latest != null) times.push(latest)
  if (d != null) times.push(d)
  if (previousEta) times.push(previousEta[0], previousEta[1])
  if (handoff != null) times.push(handoff)

  const minT = Math.min(...times)
  const maxT = Math.max(...times, minT + 5 * MIN)
  const pad = Math.max(MIN, Math.round((maxT - minT) * 0.08))
  const start = minT - pad
  const end = maxT + pad
  const span = Math.max(MIN, end - start)
  const pct = (t: number) => Math.max(2, Math.min(98, ((t - start) / span) * 100))

  const sign = margin == null ? '' : margin < 0 ? '−' : margin > 0 ? '+' : ''
  const marginTone: StatusTone =
    margin == null ? 'muted' : margin < 0 ? 'bad' : margin <= 2 ? 'warn' : 'ok'

  const replyOverdue =
    alert && ['sent', 'received', 'reconfirm'].includes(alert.status) && now >= alert.replyBy
  const milestones = [
    { key: 'sent', label: 'Sent', done: !!alert },
    {
      key: 'received',
      label: 'Receipt',
      done: !!alert && ['received', 'accepted', 'reconfirm', 'completed'].includes(alert.status),
    },
    {
      key: 'accepted',
      label: 'Accepted',
      done: !!alert && ['accepted', 'reconfirm', 'completed'].includes(alert.status),
    },
    {
      key: 'reconfirm',
      label:
        alert?.status === 'withdrawn'
          ? 'Withdrawn'
          : alert?.status === 'declined'
            ? 'Declined'
            : alert?.status === 'expired'
              ? 'Expired'
              : 'Reconfirm',
      done:
        !!alert &&
        ['reconfirm', 'withdrawn', 'declined', 'expired', 'refused'].includes(alert.status),
      warn:
        !!alert &&
        ['reconfirm', 'withdrawn', 'declined', 'expired', 'refused'].includes(alert.status),
    },
    { key: 'arrived', label: 'Arrived', done: journey === 'arrived' || journey === 'handoff' },
    { key: 'handoff', label: 'Handoff', done: journey === 'handoff' },
  ]

  return (
    <section className="panel timeline-v2" aria-label="Arrival window">
      <div className="tl-head">
        <div className="tl-title-row">
          <h2>Arrival window</h2>
          <Status tone={windowTone(w.status)} label={w.status.replace('_', ' ')} />
          {margin != null && (
            <div className={`margin-pill margin-${marginTone}`}>
              <strong>
                {sign}
                {Math.abs(margin)} min
              </strong>
              <span>{margin < 0 ? 'beyond confirmation' : 'within commitment'}</span>
            </div>
          )}
        </div>
        <div className="tl-clocks">
          <Metric label="Now (IST)" value={time(now)} />
          <Metric label="Route ETA" value={current ? eta(current) : '—'} />
          <Metric
            label="Commitment until"
            value={time(d)}
            sub={d == null ? 'No case acceptance' : 'Case deadline'}
          />
          {alert && ['sent', 'received', 'reconfirm'].includes(alert.status) && (
            <Metric
              label="Reply by"
              value={replyTime(alert.replyBy)}
              tone={replyOverdue ? 'bad' : 'warn'}
              sub={replyOverdue ? 'Overdue' : 'Desk response'}
            />
          )}
          <Metric
            label="Est. handoff"
            value={time(handoff)}
            sub={handoff != null ? 'Arrival/prep + handover' : undefined}
          />
        </div>
      </div>

      <div className="tl-axis-box">
        <div className="tl-track">
          <div className="tl-now-line" style={{ left: `${pct(now)}%` }}>
            <span>Now {time(now)}</span>
          </div>

          {previousEta && (
            <div
              className="tl-band-prev"
              style={{
                left: `${pct(previousEta[0])}%`,
                width: `${Math.max(1.5, pct(previousEta[1]) - pct(previousEta[0]))}%`,
              }}
              title={`Previous ETA: ${time(previousEta[0])}–${time(previousEta[1])}`}
            />
          )}

          {earliest != null && latest != null && (
            <div
              className={`tl-band tl-band-${margin != null && margin < 0 ? 'bad' : 'ok'}`}
              style={{
                left: `${pct(earliest)}%`,
                width: `${Math.max(2, pct(latest) - pct(earliest))}%`,
              }}
            >
              <span className="tl-band-label">
                {time(earliest)}–{time(latest)}
              </span>
            </div>
          )}

          {d != null && (
            <div className="tl-deadline-line" style={{ left: `${pct(d)}%` }}>
              <span>Commit {time(d)}</span>
            </div>
          )}
        </div>
        <div className="tl-scale">
          <span>{time(start)}</span>
          <span>{time(Math.round((start + end) / 2))}</span>
          <span>{time(end)} IST</span>
        </div>
      </div>

      <div className="tl-foot">
        <p className="tl-action">{w.action}</p>
        <ol className="tl-milestones" aria-label="Commitment lifecycle">
          {milestones.map((m) => (
            <li
              key={m.key}
              className={
                m.warn ? 'ms-warn' : m.done ? 'ms-done' : 'ms-pending'
              }
            >
              {m.label}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function DetailDrawer({
  tabs,
  active,
  onSelect,
  children,
}: {
  tabs: { id: string; label: string; count?: number }[]
  active: string | null
  onSelect: (id: string | null) => void
  children: ReactNode
}) {
  return (
    <section className="panel drawer-panel" aria-label="Operational details">
      <div className="drawer-tabs" role="tablist">
        {tabs.map((t) => {
          const isOpen = active === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isOpen}
              className={`drawer-tab${isOpen ? ' is-active' : ''}`}
              onClick={() => onSelect(isOpen ? null : t.id)}
            >
              {t.label}
              {t.count != null && <span className="drawer-count">{t.count}</span>}
            </button>
          )
        })}
        {active && (
          <button
            type="button"
            className="drawer-close"
            onClick={() => onSelect(null)}
            aria-label="Close details drawer"
          >
            <ChevronUp size={14} strokeWidth={2} aria-hidden="true" />
            <span>Collapse</span>
          </button>
        )}
      </div>
      {active && <div className="drawer-body">{children}</div>}
    </section>
  )
}
