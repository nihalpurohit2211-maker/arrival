'use client'

import { useState } from 'react'
import type { View } from '../src/view.ts'
import { codes, MIN, type Alert, type Resource } from '../src/domain.ts'
import { nodes } from '../src/roads.ts'
import { replyTime, time, type Send } from './shared'
import { RESOURCE_GROUPS, RESOURCE_META, resourceLabel } from './resources'

function computeAcceptUntil(v: View, facility: string): number {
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

function alertBadge(status: Alert['status']): { icon: string; label: string; cls: string } {
  switch (status) {
    case 'accepted':
      return { icon: '✓', label: 'ACCEPTED', cls: 'ia-band-ok' }
    case 'sent':
      return { icon: '◐', label: 'PRE-ALERT SENT', cls: 'ia-band-warn' }
    case 'received':
      return { icon: '◐', label: 'ACKNOWLEDGED', cls: 'ia-band-warn' }
    case 'reconfirm':
      return { icon: '▲', label: 'RECONFIRM NEEDED', cls: 'ia-band-bad' }
    case 'completed':
      return { icon: '✓', label: 'COMPLETED', cls: 'ia-band-muted' }
    case 'superseded':
      return { icon: '○', label: 'SUPERSEDED', cls: 'ia-band-muted' }
    case 'declined':
      return { icon: '■', label: 'DECLINED', cls: 'ia-band-bad' }
    case 'withdrawn':
      return { icon: '■', label: 'WITHDRAWN', cls: 'ia-band-bad' }
    case 'refused':
      return { icon: '■', label: 'REFUSED', cls: 'ia-band-bad' }
    case 'expired':
      return { icon: '■', label: 'EXPIRED', cls: 'ia-band-bad' }
    case 'timeout':
      return { icon: '■', label: 'REPLY OVERDUE', cls: 'ia-band-bad' }
    default:
      return { icon: '○', label: String(status).toUpperCase(), cls: 'ia-band-muted' }
  }
}

export function DeskWorkspace({
  v,
  send,
  facility,
  onFacility,
}: {
  v: View
  send: Send
  facility: string
  onFacility: (f: string) => void
}) {
  const [minutesFromNow, setMinutesFromNow] = useState(20)
  const [declineReason, setDeclineReason] = useState('No ICU/bed capacity at this time')
  const [localChecklist, setLocalChecklist] = useState<string[]>([])
  const [resource, setResource] = useState<Resource>('slot')
  const [count, setCount] = useState(1)
  const [horizon, setHorizon] = useState(30)

  const a = v.alert
  const f = v.facilities?.[0]
  const facilityLabel = nodes[facility]?.label ?? f?.name ?? `Facility ${facility}`

  const journeyClosed = v.journey === 'handoff' || v.journey === 'cancelled'
  const alertCompleted = a?.status === 'completed'
  const closed = journeyClosed || alertCompleted

  const live =
    !closed &&
    Boolean(a) &&
    v.destination === facility &&
    ['sent', 'received', 'accepted', 'reconfirm'].includes(a!.status)
  const atDoor = !closed && Boolean(a) && v.destination === facility && v.journey === 'arrived'
  const superseded =
    Boolean(a) &&
    ['superseded', 'declined', 'withdrawn', 'expired', 'refused', 'timeout'].includes(a!.status)

  const isReconfirm = !closed && a?.status === 'reconfirm'
  const canRespond = live && !atDoor && ['sent', 'received', 'reconfirm'].includes(a?.status ?? '')
  const primaryAcceptUntil = computeAcceptUntil(v, facility)
  const customAcceptUntil = v.now + minutesFromNow * MIN

  const statusMeta = a ? alertBadge(a.status) : null
  const responseRemainingSec =
    live && a ? Math.round((a.replyBy - v.now) / 1000) : null
  const availableCaps = f?.capabilities ?? [...codes]

  return (
    <div className="ia-desk-layout">
      {/* Strictly scoped facility header */}
      <div className="ia-subbar">
        <div className="ia-subbar-left">
          <span className="ia-chip ia-chip-tier">{facilityLabel}</span>
          <span className="ia-muted" style={{ fontSize: 12.5 }}>
            Scoped strictly to {facilityLabel} — other hospitals&apos; routes, alerts, and fleet queues are hidden.
          </span>
        </div>
        <div className="ia-subbar-actions">
          {['A', 'B', 'C', 'D'].map((id) => (
            <button
              key={id}
              type="button"
              className={'ia-btn-sm' + (facility === id ? ' is-active' : '')}
              onClick={() => onFacility(id)}
            >
              Desk {id}
            </button>
          ))}
        </div>
      </div>

      {/* Closed journey banner */}
      {closed && (
        <div
          className="ia-notice"
          role="status"
          style={{
            background: '#edf3f0',
            borderColor: '#c9dcd3',
            color: 'var(--forest)',
          }}
        >
          <strong>
            {v.journey === 'handoff' || alertCompleted
              ? 'Journey closed — handoff completed.'
              : 'Journey closed — transfer cancelled.'}
          </strong>
          <span>Write actions are disabled for this record.</span>
        </div>
      )}

      {/* 3-zone workstation grid */}
      <div className="ia-desk-grid">
        {/* Zone 1: Incoming Queue */}
        <section className="ia-card" aria-label="Incoming pre-alert queue">
          <div className="ia-pane-head">
            <h2>Incoming queue</h2>
            <span className="ia-chip ia-chip-neutral">{live || atDoor ? '1 active' : '0 active'}</span>
          </div>

          {live || atDoor ? (
            <div
              className="ia-desk-queue-item"
              style={{
                borderColor:
                  a?.status === 'accepted'
                    ? 'var(--approved)'
                    : a?.status === 'reconfirm'
                      ? 'var(--critical)'
                      : 'var(--border)',
                background: a?.status === 'accepted' ? '#f2faf6' : 'var(--surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <strong>{v.caseId.toUpperCase()}</strong>
                {statusMeta && (
                  <span className={`ia-band ${statusMeta.cls}`} style={{ fontSize: 10.5 }}>
                    <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
                  </span>
                )}
              </div>
              <p style={{ fontSize: 13 }}>
                ETA: <strong>{v.eta ? `${time(v.eta[0])}–${time(v.eta[1])}` : '—'}</strong>
              </p>
              <small className="ia-muted">
                {a?.status === 'accepted'
                  ? `Held through ${time(a.until)}`
                  : a
                    ? `Reply by ${replyTime(a.replyBy)}`
                    : '—'}
              </small>
            </div>
          ) : closed ? (
            <div className="ia-desk-queue-item" style={{ background: 'var(--canvas)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <strong>{v.caseId.toUpperCase()}</strong>
                <span className="ia-band ia-band-muted">
                  {v.journey === 'handoff' || alertCompleted ? 'HANDOFF COMPLETE' : 'CLOSED'}
                </span>
              </div>
              <p className="ia-muted">
                {v.journey === 'handoff' || alertCompleted
                  ? 'Journey closed — handoff completed.'
                  : 'Transfer cancelled. No further desk action.'}
              </p>
            </div>
          ) : superseded ? (
            <div className="ia-desk-queue-item" style={{ background: 'var(--canvas)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <strong>{v.caseId.toUpperCase()}</strong>
                {statusMeta && (
                  <span className={`ia-band ${statusMeta.cls}`} style={{ fontSize: 10.5 }}>
                    {statusMeta.label}
                  </span>
                )}
              </div>
              <p className="ia-muted">Superseded — no active commitment required for {facilityLabel}.</p>
            </div>
          ) : (
            <div
              style={{
                background: 'var(--canvas)',
                border: '1px dashed var(--border)',
                borderRadius: 8,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <strong style={{ fontSize: 13, color: 'var(--forest)' }}>No active pre-alerts</strong>
              <p className="ia-muted" style={{ fontSize: 12.5 }}>
                This desk monitors incoming ambulance pre-alerts, arrival commitments, and
                resource readiness strictly for <strong>{facilityLabel}</strong>.
              </p>
            </div>
          )}
        </section>

        {/* Zone 2: Active Pre-alert Details */}
        <section className="ia-card" aria-label="Active pre-alert details">
          <div className="ia-pane-head">
            <h2>Pre-alert · {v.caseId.toUpperCase()}</h2>
            {statusMeta && (
              <span className={`ia-band ${statusMeta.cls}`}>
                <span aria-hidden="true">{statusMeta.icon}</span> {statusMeta.label}
              </span>
            )}
          </div>

          {live || atDoor ? (
            <>
              <div className="ia-desk-hero">
                <div>
                  <small>Estimated arrival band</small>
                  <strong className="ia-big-eta">
                    {v.eta ? `${time(v.eta[0])}–${time(v.eta[1])}` : '—'}
                  </strong>
                </div>
                <div>
                  <small>Response deadline</small>
                  <strong style={{ fontSize: 16 }}>
                    {a?.status === 'accepted'
                      ? 'Committed'
                      : a
                        ? replyTime(a.replyBy)
                        : '—'}
                  </strong>
                  {responseRemainingSec != null && a?.status !== 'accepted' && (
                    <small
                      className={responseRemainingSec < 0 ? 'ia-text-bad' : 'ia-muted'}
                    >
                      {responseRemainingSec >= 0
                        ? `${Math.ceil(responseRemainingSec / 60)} min remaining (sim)`
                        : 'Reply overdue'}
                    </small>
                  )}
                </div>
                <div>
                  <small>Committed through</small>
                  <strong style={{ fontSize: 16 }}>{time(a?.until)}</strong>
                  {a?.sourceTier && (
                    <small className="ia-muted">
                      {a.sourceTier === 'phone' ? 'Phone-verified' : 'Desk-accepted'}
                    </small>
                  )}
                </div>
              </div>

              {isReconfirm && (
                <div className="ia-banner-warn" role="alert">
                  <strong>Commitment needs reconfirmation</strong>
                  <span>
                    {v.warning ||
                      'Commitment needs reconfirmation — review revised ETA or capacity.'}{' '}
                    Current commitment ends {time(a?.until)}. Extend or decline so dispatch can coordinate alternatives.
                  </span>
                </div>
              )}

              {a?.status === 'accepted' && (
                <div
                  style={{
                    background: '#e3f4ec',
                    border: '1px solid #b5decb',
                    color: 'var(--forest)',
                    padding: '9px 12px',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                >
                  <strong>✓ Bay commitment active through {time(a.until)} IST.</strong>{' '}
                  {atDoor
                    ? 'Ambulance has arrived at the hospital door. Complete handoff or record refusal.'
                    : 'No duplicate action required unless capacity changes.'}
                </div>
              )}

              <div>
                <h3 style={{ fontSize: 13.5, marginBottom: 6 }}>Required clinical resources</h3>
                <ul className="ia-reason-list">
                  {(v.needs ?? []).map((r) => {
                    const obs = f?.observations.find((o) => o.resource === r)
                    const fresh = obs && obs.freshUntil > v.now
                    return (
                      <li key={r}>
                        <strong>{resourceLabel(r)}</strong>:{' '}
                        {obs ? `${obs.count} (${obs.basis})` : 'Not reported'}{' '}
                        <span
                          className={'ia-chip ' + (fresh ? 'ia-chip-ok' : 'ia-chip-warn')}
                          style={{ fontSize: 11, marginLeft: 4 }}
                        >
                          {fresh ? 'Fresh' : obs ? 'Stale' : 'Missing'}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div className="ia-local-checklist">
                <small className="ia-muted">
                  Local bay preparation checklist (this browser tab only — not shared with dispatch)
                </small>
                {['Receiving bay / bed cleared', 'Specialist team alerted', 'Handover desk ready'].map(
                  (item) => (
                    <label key={item} className="ia-check-item">
                      <input
                        type="checkbox"
                        checked={localChecklist.includes(item)}
                        onChange={() =>
                          setLocalChecklist((prev) =>
                            prev.includes(item)
                              ? prev.filter((x) => x !== item)
                              : [...prev, item],
                          )
                        }
                      />
                      <span>{item}</span>
                    </label>
                  ),
                )}
              </div>
            </>
          ) : closed ? (
            <div
              style={{
                background: 'var(--canvas)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <strong style={{ color: 'var(--forest)', display: 'block', marginBottom: 4 }}>
                {v.journey === 'handoff' || alertCompleted
                  ? 'Journey closed — handoff completed'
                  : 'Journey closed — transfer cancelled'}
              </strong>
              <p className="ia-muted">
                All response and acceptance controls are locked for this completed transfer.
              </p>
            </div>
          ) : superseded ? (
            <div
              style={{
                background: 'var(--canvas)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <strong style={{ color: 'var(--graphite)', display: 'block', marginBottom: 4 }}>
                Superseded ({statusMeta?.label ?? a?.status})
              </strong>
              <p className="ia-muted">
                Late acceptance is rejected by the server. Wait for a fresh pre-alert if dispatch re-routes here.
              </p>
            </div>
          ) : (
            <div
              style={{
                background: 'var(--canvas)',
                border: '1px dashed var(--border)',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <strong style={{ color: 'var(--forest)', display: 'block', marginBottom: 4 }}>
                Waiting for dispatch pre-alert
              </strong>
              <p className="ia-muted">
                When dispatch approves {facilityLabel}, the inbound ETA band, required clinical
                resources, and response deadline will appear here. Use the readiness panel on the
                right to keep your reported capacity fresh.
              </p>
            </div>
          )}
        </section>

        {/* Zone 3: Readiness Update & Collapsible 20-Resource Catalogue */}
        <section className="ia-card" aria-label="Facility readiness">
          <h2>Facility readiness</h2>
          <p className="ia-muted" style={{ fontSize: 12 }}>
            Gross counts are reported before active case claims are deducted.
          </p>
          <div className="ia-form-col">
            <label>
              Resource
              <select
                value={resource}
                disabled={closed}
                onChange={(e) => setResource(e.target.value as Resource)}
              >
                {RESOURCE_GROUPS.map((group) => {
                  const items = availableCaps.filter(
                    (c) => RESOURCE_META[c]?.group === group,
                  )
                  if (!items.length) return null
                  return (
                    <optgroup key={group} label={group}>
                      {items.map((c) => (
                        <option key={c} value={c}>
                          {resourceLabel(c)}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
            </label>
            <label>
              Count (gross)
              <input
                type="number"
                min={0}
                max={100}
                disabled={closed}
                value={count}
                onChange={(e) => setCount(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              />
            </label>
            <label>
              Horizon (min)
              <input
                type="number"
                min={5}
                max={240}
                disabled={closed}
                value={horizon}
                onChange={(e) => setHorizon(Math.max(5, Math.min(240, Number(e.target.value) || 5)))}
              />
            </label>
            <button
              type="button"
              className="ia-btn-primary"
              disabled={closed}
              onClick={() =>
                send({
                  type: 'readiness',
                  facility,
                  resource,
                  count,
                  until: v.now + horizon * MIN,
                })
              }
            >
              Update readiness
            </button>
          </div>

          <details className="ia-catalogue-drawer">
            <summary>
              Full resource catalogue ({f?.observations.length ?? 0} / {codes.length} reported)
            </summary>
            <ul className="ia-reason-list" style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto' }}>
              {codes.map((code) => {
                const obs = f?.observations.find((o) => o.resource === code)
                const supported = f?.capabilities.includes(code)
                const fresh = obs && obs.freshUntil > v.now
                return (
                  <li key={code} style={{ fontSize: 12 }}>
                    <strong>{resourceLabel(code)}</strong>:{' '}
                    {!supported ? (
                      <span className="ia-muted">Not offered</span>
                    ) : obs ? (
                      <>
                        {obs.count} ({obs.basis}) · until {time(obs.availableThrough)}{' '}
                        <span
                          className={'ia-chip ' + (fresh ? 'ia-chip-ok' : 'ia-chip-warn')}
                          style={{ fontSize: 10.5, padding: '1px 6px' }}
                        >
                          {fresh ? 'Fresh' : 'Stale'}
                        </span>
                      </>
                    ) : (
                      <span className="ia-text-warn">Not reported</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </details>
        </section>
      </div>

      {/* Sticky bottom action bar */}
      <footer className="ia-sticky-actions" aria-label="Desk response actions">
        <button
          type="button"
          className="ia-btn-secondary"
          disabled={closed || !live || a?.status !== 'sent'}
          onClick={() => send({ type: 'ack', facility, alertId: a?.id })}
        >
          Acknowledge
        </button>

        <button
          type="button"
          className="ia-btn-primary"
          disabled={closed || !canRespond}
          onClick={() =>
            send({
              type: 'accept',
              facility,
              alertId: a?.id,
              until: primaryAcceptUntil,
            })
          }
        >
          Accept through {time(primaryAcceptUntil)}
        </button>

        <div className="ia-custom-accept" style={{ flexWrap: 'wrap', gap: 6 }}>
          <button
            type="button"
            className="ia-btn-sm"
            disabled={closed || !canRespond}
            onClick={() => setMinutesFromNow(10)}
          >
            +10m
          </button>
          <button
            type="button"
            className="ia-btn-sm"
            disabled={closed || !canRespond}
            onClick={() => setMinutesFromNow(15)}
          >
            +15m
          </button>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12,
              color: 'var(--muted)',
            }}
          >
            <span>Minutes from now (sim)</span>
            <input
              aria-label="Minutes from now (sim)"
              type="number"
              min={1}
              max={120}
              disabled={closed}
              value={minutesFromNow}
              onChange={(e) =>
                setMinutesFromNow(Math.max(1, Math.min(120, Number(e.target.value) || 1)))
              }
              style={{ width: 64, minHeight: 30, padding: '4px 6px' }}
            />
          </label>
          <button
            type="button"
            className="ia-btn-sm"
            disabled={closed || !canRespond}
            onClick={() =>
              send({
                type: 'accept',
                facility,
                alertId: a?.id,
                until: customAcceptUntil,
              })
            }
          >
            Accept custom ({time(customAcceptUntil)})
          </button>
        </div>

        <input
          aria-label="Decline reason"
          disabled={closed}
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          placeholder="Decline reason…"
          style={{ minHeight: 32, padding: '4px 9px', fontSize: 12.5, flex: '1 1 160px' }}
        />
        <button
          type="button"
          className="ia-btn-danger"
          disabled={closed || !live || a?.status === 'accepted'}
          onClick={() =>
            send({ type: 'decline', facility, alertId: a?.id, reason: declineReason })
          }
        >
          Decline
        </button>

        <button
          type="button"
          className="ia-btn-sm"
          disabled={closed || !live || a?.until == null}
          onClick={() => send({ type: 'withdraw', facility, alertId: a?.id })}
        >
          Withdraw
        </button>

        {atDoor && (
          <button
            type="button"
            className="ia-btn-danger"
            disabled={closed}
            onClick={() =>
              send({
                type: 'refuse',
                facility,
                alertId: a?.id,
                reason: 'No capacity at door',
              })
            }
          >
            Refuse at door
          </button>
        )}
      </footer>
    </div>
  )
}
