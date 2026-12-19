'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ShieldAlert,
} from 'lucide-react'
import { codes, MIN, START, type Observation, type Resource } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import {
  ActionBar,
  ConflictNotice,
  DataTable,
  EmptyState,
  Metric,
  SourceAge,
  Status,
  replyTime,
  time,
} from './ui'
import { RESOURCE_META } from './resources'
import { roleUrl, type Send } from './shared'

const PREP_ITEMS = [
  'Bay / bed cleared and intake team alerted',
  'Required specialist / equipment staged',
  'Handover reception desk notified',
]

function isFresh(o: Observation, now: number) {
  return o.freshUntil > now
}

export function DeskWorkspace({
  v,
  facility,
  send,
  writeError,
}: {
  v: View
  facility: string
  send: Send
  writeError?: string
}) {
  const f = v.facilities?.[0]
  const a = v.alert
  const observations = f?.observations ?? []

  const [resource, setResource] = useState<Resource>('slot')
  const [count, setCount] = useState('1')
  const [untilMin, setUntilMin] = useState('30')
  const [customMin, setCustomMin] = useState('25')
  const [prepChecks, setPrepChecks] = useState<Record<string, boolean>>({})
  const [drawerOpen, setDrawerOpen] = useState(true)
  const [confirmRefuse, setConfirmRefuse] = useState(false)

  const active = Boolean(a && ['sent', 'received', 'accepted', 'reconfirm'].includes(a.status))
  const pending = Boolean(a && ['sent', 'received', 'reconfirm'].includes(a.status))
  const atDoor = Boolean(a && v.destination === facility && v.journey === 'arrived')
  const handedOff = Boolean(a && (v.journey === 'handoff' || a.status === 'completed'))
  const late = Boolean(a && a.replyBy <= v.now && pending)
  const showRefuseConfirm = confirmRefuse && atDoor

  const etaRange = v.eta?.length === 2 ? `${time(v.eta[0])}–${time(v.eta[1])}` : '—'
  const etaLatest = v.eta?.[1]
  const countdownText = atDoor
    ? 'At door'
    : handedOff
      ? 'Handed off'
      : v.eta?.length === 2
        ? `${Math.max(0, Math.round((v.eta[0] - v.now) / MIN))}–${Math.max(
            0,
            Math.round((v.eta[1] - v.now) / MIN),
          )} min`
        : '—'
  const marginMin =
    a?.until != null && etaLatest != null ? Math.round((a.until - etaLatest) / MIN) : null

  const istHourBase = START + Math.floor((v.now - START) / 3600000) * 3600000
  const acceptTarget = a?.facility === 'C' ? 25 : 16
  const acceptTime = istHourBase + acceptTarget * MIN
  const extendTime = istHourBase + 25 * MIN
  const acceptedExtendTime =
    a?.until != null ? Math.max(a.until + 10 * MIN, v.now + 10 * MIN) : extendTime
  const customAcceptTime = istHourBase + Math.max(1, Number(customMin) || 25) * MIN

  const freshCount = observations.filter((o) => isFresh(o, v.now)).length
  const staleCount = observations.length - freshCount
  const slotObs = observations.find((o) => o.resource === 'slot')
  const teamObs = observations.find((o) => o.resource === 'team')
  const selectedObs = observations.find((o) => o.resource === resource)
  const latestObs = observations.reduce<Observation | undefined>(
    (best, cur) => (!best || cur.observedAt > best.observedAt ? cur : best),
    undefined,
  )
  const earliestFreshUntil = observations.reduce<number | null>(
    (min, cur) => (min == null || cur.freshUntil < min ? cur.freshUntil : min),
    null,
  )

  const queueCount = active || atDoor ? 1 : 0
  const replyMinsLeft = a ? Math.max(0, Math.ceil((a.replyBy - v.now) / MIN)) : null

  return (
    <div className="desk-wrap">
      <ConflictNotice writeError={writeError} />

      {/* Scoped Facility Header */}
      <section className="panel desk-header" aria-label="Facility header">
        <div className="line">
          <div>
            <div className="row">
              <Building2 size={18} strokeWidth={2} aria-hidden="true" />
              <h2>{f?.name ?? `Facility ${facility}`} · Receiving Desk</h2>
              <Status
                tone={queueCount > 0 ? 'info' : 'muted'}
                label={`${queueCount} inbound`}
              />
              <Status
                tone={staleCount > 0 ? 'warn' : observations.length > 0 ? 'ok' : 'muted'}
                label={
                  observations.length > 0
                    ? `Ready ${freshCount}/${observations.length} fresh`
                    : 'No readiness feed'
                }
              />
            </div>
            <p className="subtext">
              Scoped strictly to {f?.name ?? `Facility ${facility}`}. No other hospital&apos;s
              alerts, routes, or audit logs are visible here.
            </p>
          </div>
          <div className="row" aria-label="Switch hospital desk">
            {['A', 'B', 'C'].map((id) => (
              <a
                key={id}
                href={roleUrl('desk', v.caseId, id)}
                className={`btn-link${id === facility ? ' is-current' : ''}`}
              >
                Desk {id}
              </a>
            ))}
          </div>
        </div>

        <div className="summary-metrics">
          <Metric
            label="Bed / slot"
            value={slotObs ? `${slotObs.count} (${slotObs.basis})` : '—'}
            tone={slotObs && slotObs.count > 0 && isFresh(slotObs, v.now) ? 'ok' : 'warn'}
          />
          <Metric
            label="Receiving team"
            value={teamObs ? `${teamObs.count} (${teamObs.basis})` : '—'}
            tone={teamObs && teamObs.count > 0 && isFresh(teamObs, v.now) ? 'ok' : 'warn'}
          />
          <Metric label="Handover" value={`${f?.handover ?? 2} min`} />
          <Metric
            label="Facility feed freshness"
            value={
              latestObs ? (
                <SourceAge
                  source={latestObs.source}
                  observedAt={latestObs.observedAt}
                  now={v.now}
                  freshUntil={earliestFreshUntil}
                />
              ) : (
                'No observations'
              )
            }
          />
        </div>
      </section>

      {/* Three-Zone Receiving Workstation */}
      <div className="desk-grid">
        {/* Left Zone: Incoming Ambulance Queue */}
        <section className="panel" aria-label="Incoming ambulance queue">
          <div className="line">
            <div className="row">
              <h2>Incoming queue</h2>
              <Status tone={queueCount > 0 ? 'info' : 'muted'} label={`${queueCount} active`} />
            </div>
          </div>

          {queueCount > 0 && a ? (
            <div className="resource-group">
              <div className="line">
                <strong>Case {v.caseId}</strong>
                <span className={`tag ${a.status}`}>{a.status}</span>
              </div>
              <p className="subtext">
                Journey: <strong>{v.journey}</strong> · ETA (IST): <strong>{etaRange}</strong>
              </p>
              <div className="row">
                <Status
                  tone={late ? 'bad' : pending ? 'warn' : 'ok'}
                  label={
                    pending
                      ? late
                        ? `Reply overdue (${replyTime(a.replyBy)})`
                        : `Reply by ${replyTime(a.replyBy)}`
                      : atDoor
                        ? 'At door'
                        : `Until ${time(a.until)}`
                  }
                />
              </div>
            </div>
          ) : (
            <>
              <EmptyState
                title="No inbound ambulances"
                detail="Dispatch sends a pre-alert here only after an operator explicitly approves this facility."
              />
              {a && (
                <div className="resource-group">
                  <div className="line">
                    <span>Last alert · {v.caseId}</span>
                    <span className={`tag ${a.status}`}>{a.status}</span>
                  </div>
                  <p className="subtext">
                    This alert is no longer active for {f?.name ?? `Facility ${facility}`}.
                  </p>
                </div>
              )}
              <div className="resource-group">
                <h3>Empty-state readiness overview</h3>
                <p className="subtext">
                  {f?.capabilities.length ?? 0} registered capabilities · {freshCount} fresh /{' '}
                  {staleCount} stale observations. Keep slot and team counts current on the right.
                </p>
              </div>
            </>
          )}
        </section>

        {/* Center Zone: Active Structured Pre-Alert Card */}
        <section className="panel desk-alert-panel" aria-label="Active pre-alert">
          <div className="line">
            <h2>Pre-alert · {v.caseId}</h2>
            {a ? (
              <span className={`tag ${a.status}`}>{a.status}</span>
            ) : (
              <Status tone="muted" label="No alert" />
            )}
          </div>

          {!a ? (
            <EmptyState
              title="No active alert for this facility"
              detail="Dispatch sends an alert here only after an operator explicitly approves this hospital. You can still update your facility readiness on the right."
            />
          ) : (
            <>
              {/* Receipt Acknowledgement Status (Receipt NEVER implies acceptance) */}
              <div className="resource-group" aria-label="Receipt acknowledgement status">
                <div className="line">
                  <strong>Receipt &amp; commitment status</strong>
                  {a.status === 'sent' && <Status tone="warn" label="Receipt unacknowledged" />}
                  {a.status === 'received' && <Status tone="info" label="Receipt acknowledged" />}
                  {a.status === 'accepted' && <Status tone="ok" label="Commitment accepted" />}
                  {a.status === 'reconfirm' && (
                    <Status tone="warn" label="Reconfirmation requested" />
                  )}
                  {!active && <Status tone="muted" label={a.status} />}
                </div>
                <p className="subtext">
                  {a.status === 'sent' &&
                    'Pending receipt acknowledgement. Receipt NEVER implies acceptance or resource reservation.'}
                  {a.status === 'received' &&
                    'Receipt acknowledged — no bed or team committed yet. Receipt NEVER implies acceptance.'}
                  {a.status === 'accepted' &&
                    'Resources are atomically claimed through the IST commitment deadline below.'}
                  {a.status === 'reconfirm' &&
                    'Dispatch requested an updated commitment deadline before arrival.'}
                  {!active &&
                    `Alert is ${a.status}. No active resource claim is held for this case.`}
                </p>
              </div>

              {atDoor && (
                <div className="warning-banner" role="status">
                  <AlertTriangle size={14} aria-hidden="true" /> Ambulance arrived at door (
                  {v.caseId}). Awaiting crew handoff or desk refusal-at-door.
                </div>
              )}

              {handedOff && (
                <div className="row">
                  <Status tone="ok" label="Arrived &amp; handed off (crew-reported)" />
                </div>
              )}

              <div className="desk-metrics">
                <Metric label="ETA band (IST)" value={etaRange} size="lg" />
                <Metric
                  label="Arrival countdown"
                  value={countdownText}
                  tone={atDoor ? 'warn' : 'info'}
                  sub={v.journey}
                />
                <Metric
                  label="Reply deadline (IST)"
                  value={replyTime(a.replyBy)}
                  tone={late ? 'bad' : pending ? 'warn' : 'muted'}
                  sub={
                    pending
                      ? late
                        ? 'Overdue'
                        : `${replyMinsLeft} min remaining`
                      : 'Responded'
                  }
                />
                <Metric
                  label="Commitment deadline (IST)"
                  value={time(a.until)}
                  tone={marginMin != null ? (marginMin < 0 ? 'bad' : 'ok') : 'muted'}
                  sub={
                    marginMin != null
                      ? `${marginMin < 0 ? '−' : '+'}${Math.abs(marginMin)} min vs latest ETA`
                      : 'Not yet accepted'
                  }
                />
              </div>

              {v.needs && v.needs.length > 0 && (
                <div className="desk-needs">
                  <h3>Coded resource requirements (no patient identifiers)</h3>
                  <div className="needs-chips">
                    {v.needs.map((r) => {
                      const obs = observations.find((o) => o.resource === r)
                      const ok = obs && obs.count > 0 && isFresh(obs, v.now)
                      return (
                        <span key={r} className="res-chip">
                          <strong>{RESOURCE_META[r]?.label ?? r}</strong>{' '}
                          <small>
                            ({r} · {obs ? `${obs.count} ${isFresh(obs, v.now) ? 'fresh' : 'stale'}` : 'unverified'})
                          </small>
                          {ok ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : (
                            <AlertTriangle size={12} aria-hidden="true" />
                          )}
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}

              {(active || atDoor) && (
                <div className="desk-prep">
                  <style>{`
                    @media (max-width: 820px) {
                      .desk-prep .prep-list label {
                        min-height: 44px;
                        padding: 8px 10px;
                        border-radius: 6px;
                        cursor: pointer;
                      }
                      .desk-prep .prep-list input[type='checkbox'] {
                        width: 20px;
                        height: 20px;
                        flex-shrink: 0;
                      }
                    }
                  `}</style>
                  <h3>
                    Preparation checklist{' '}
                    <small>(Local checklist — not persisted to dispatch)</small>
                  </h3>
                  <div className="prep-list">
                    {PREP_ITEMS.map((item) => (
                      <label key={item}>
                        <input
                          type="checkbox"
                          checked={!!prepChecks[item]}
                          onChange={() =>
                            setPrepChecks((prev) => ({ ...prev, [item]: !prev[item] }))
                          }
                        />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <ActionBar>
                {a.status === 'sent' && (
                  <button
                    type="button"
                    onClick={() => send({ type: 'ack', facility, alertId: a.id })}
                  >
                    <Clock size={14} aria-hidden="true" />
                    Acknowledge Receipt
                  </button>
                )}

                {pending && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      send({ type: 'accept', facility, alertId: a.id, until: acceptTime })
                    }
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    {`Accept through ${time(acceptTime)}`}
                  </button>
                )}

                {pending && a.status === 'reconfirm' && (
                  <button
                    type="button"
                    onClick={() =>
                      send({ type: 'accept', facility, alertId: a.id, until: extendTime })
                    }
                  >
                    {`Extend through ${time(extendTime)}`}
                  </button>
                )}

                {a.status === 'accepted' && !atDoor && a.until != null && (
                  <button
                    type="button"
                    onClick={() =>
                      send({ type: 'accept', facility, alertId: a.id, until: acceptedExtendTime })
                    }
                  >
                    {`Extend commitment to ${time(acceptedExtendTime)}`}
                  </button>
                )}

                {pending && v.journey === 'enroute' && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => send({ type: 'decline', facility, alertId: a.id })}
                  >
                    Decline
                  </button>
                )}

                {a.status === 'accepted' && !atDoor && a.until != null && v.journey === 'enroute' && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => send({ type: 'withdraw', facility, alertId: a.id })}
                  >
                    Withdraw
                  </button>
                )}

                {atDoor && !showRefuseConfirm && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => setConfirmRefuse(true)}
                  >
                    <ShieldAlert size={14} aria-hidden="true" />
                    Refuse at door…
                  </button>
                )}
              </ActionBar>

              {showRefuseConfirm && (
                <div className="ui-error" role="alert">
                  <strong>Confirm refusal at door for {v.caseId}</strong>
                  <p>
                    Refusal at door releases active resource claims, excludes{' '}
                    {f?.name ?? `Facility ${facility}`}, and returns the case to dispatch for
                    rerouting.
                  </p>
                  <ActionBar>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => {
                        setConfirmRefuse(false)
                        send({ type: 'refuse', facility, alertId: a.id })
                      }}
                    >
                      Confirm refusal at door
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setConfirmRefuse(false)}
                    >
                      Cancel
                    </button>
                  </ActionBar>
                </div>
              )}

              {(pending || (a.status === 'accepted' && !atDoor)) && (
                <div className="row custom-until">
                  <label>
                    Custom minute (:MM)
                    <input
                      type="number"
                      min="1"
                      max="59"
                      value={customMin}
                      onChange={(e) => setCustomMin(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      send({ type: 'accept', facility, alertId: a.id, until: customAcceptTime })
                    }
                  >
                    {a.status === 'accepted'
                      ? `Extend custom (${time(customAcceptTime)})`
                      : `Accept custom (${time(customAcceptTime)})`}
                  </button>
                </div>
              )}

              {a.status === 'accepted' && !atDoor && (
                <p className="subtext">
                  Arrival and handoff are reported by the ambulance crew / driver. Refusal at door
                  becomes available here once arrival is reported.
                </p>
              )}
            </>
          )}
        </section>

        {/* Right Zone: Facility Readiness Summary & Focused Manual Edit Drawer */}
        <section className="panel desk-readiness-panel" aria-label="Facility readiness">
          <div className="line">
            <div>
              <h2>Facility readiness</h2>
              <p className="subtext">
                Manual updates are marked <code>manual</code> and remain fresh for 30 simulated
                minutes.
              </p>
            </div>
            <button
              type="button"
              className="btn-ghost"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              <Edit3 size={14} aria-hidden="true" />
              <span>Edit readiness</span>
              {drawerOpen ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="desk-metrics">
            <Metric
              label="Fresh resources"
              value={`${freshCount}/${observations.length}`}
              tone={staleCount > 0 ? 'warn' : 'ok'}
            />
            <Metric
              label="Stale feeds"
              value={staleCount}
              tone={staleCount > 0 ? 'bad' : 'muted'}
            />
            <Metric label="Handover" value={`${f?.handover ?? 2} min`} />
          </div>

          {drawerOpen && (
            <div className="resource-group" aria-label="Manual readiness edit drawer">
              <div className="line">
                <strong>Manual readiness update</strong>
                {selectedObs && (
                  <SourceAge
                    source={selectedObs.source}
                    observedAt={selectedObs.observedAt}
                    now={v.now}
                    freshUntil={selectedObs.freshUntil}
                  />
                )}
              </div>
              {selectedObs && (
                <p className="subtext">
                  Current: <strong>{selectedObs.count}</strong> ({selectedObs.basis}) · Through{' '}
                  {time(selectedObs.availableThrough)}
                </p>
              )}
              <div className="readiness-form">
                <label>
                  Resource
                  <select
                    aria-label="Resource"
                    value={resource}
                    onChange={(e) => setResource(e.target.value as Resource)}
                  >
                    {codes.map((c) => (
                      <option key={c} value={c}>
                        {RESOURCE_META[c]?.label ?? c} ({c})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  New count (gross/effective)
                  <input
                    aria-label="New count"
                    type="number"
                    min="0"
                    max="10000"
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                  />
                </label>
                <label>
                  Horizon (min)
                  <input
                    aria-label="Horizon minutes"
                    type="number"
                    min="1"
                    max="1440"
                    value={untilMin}
                    onChange={(e) => setUntilMin(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    send({
                      type: 'readiness',
                      facility,
                      resource,
                      count: Math.max(0, Number(count) || 0),
                      until: v.now + Math.max(1, Number(untilMin) || 30) * MIN,
                    })
                  }
                >
                  Update readiness
                </button>
              </div>
            </div>
          )}

          <DataTable
            headers={['Resource', 'Count (Basis)', 'Through', 'Source & Age']}
            rows={observations.map((o) => [
              `${RESOURCE_META[o.resource]?.label ?? o.resource} (${o.resource})`,
              <strong key={`${o.resource}-cnt`}>
                {o.count} ({o.basis})
              </strong>,
              time(o.availableThrough),
              <SourceAge
                key={`${o.resource}-src`}
                source={o.source}
                observedAt={o.observedAt}
                now={v.now}
                freshUntil={o.freshUntil}
              />,
            ])}
            empty="No readiness observations recorded yet. Open the manual readiness drawer above to report capacity."
          />
        </section>
      </div>
    </div>
  )
}
