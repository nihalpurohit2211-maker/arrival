'use client'

import { useEffect, useState } from 'react'
import type { View } from '../src/view.ts'
import { codes, MIN, type Alert, type CoverageBand, type Decision, type Resource } from '../src/domain.ts'
import { nodes } from '../src/roads.ts'
import { computeAcceptUntil, replyTime, time, type Send } from './shared'
import { WindowBar } from './WindowBar'
import { RESOURCE_GROUPS, RESOURCE_META, resourceLabel, resourceShort } from './resources'

const STEPPER_RESOURCES: Resource[] = ['slot', 'team', 'ventilator', 'icu']

const SHORT_CAP_LABELS: Partial<Record<Resource, string>> = {
  neurosurgery: 'Neuro',
  paediatrics: 'Paeds',
  cardiology: 'Cardio',
  obstetrics: 'OB/GYN',
  isolation: 'Isolation',
  wideBore: 'Wide-bore',
  blood: 'Blood',
  dialysis: 'Dialysis',
  bariatric: 'Bariatric',
  theatre: 'Theatre',
  oxygen: 'Oxygen',
  stroke: 'Stroke',
  burns: 'Burns',
  trauma: 'Trauma',
  ct: 'CT',
  mri: 'MRI',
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
  const capsKey = f?.capabilities.join(',') ?? ''
  const stepperResources = STEPPER_RESOURCES.filter((r) => f?.capabilities.includes(r) ?? false)
  const toggleResources = (f?.capabilities ?? []).filter((r) => !STEPPER_RESOURCES.includes(r))

  useEffect(() => {
    if (!f) return
    if (!f.capabilities.includes(resource)) {
      const next = f.capabilities.includes('slot') ? 'slot' : f.capabilities[0]
      if (next) setResource(next)
    }
  }, [facility, capsKey, resource, f])

  const deskIds = v.hasFacilityD || facility === 'D' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C']

  // Derive scoped WindowBar state strictly from this desk's own alert and ETA view (no backend leak).
  const deskWindowState: Decision['window'] = (() => {
    const earliest = v.eta?.[0] ?? null
    const latest = v.eta?.[1] ?? null
    const deadline =
      a && a.until != null && ['accepted', 'reconfirm', 'expired'].includes(a.status)
        ? a.until
        : null
    const margin = deadline != null && latest != null ? (deadline - latest) / MIN : null
    const responseDeadline =
      a && ['sent', 'received', 'reconfirm'].includes(a.status) ? a.replyBy : null
    const suggestedThrough =
      latest != null ? Math.max(deadline ?? 0, latest + 2 * MIN) : null
    const minExtensionMin =
      deadline != null && latest != null ? Math.max(0, Math.ceil((latest - deadline) / MIN)) : null
    const sourceTier: Decision['window']['sourceTier'] =
      a && ['accepted', 'reconfirm'].includes(a.status)
        ? (a.sourceTier ?? 'desk')
        : 'unknown'

    if (a?.status === 'reconfirm') {
      return {
        status: 'reconfirm',
        coverage: 'BREACH',
        sourceTier,
        margin,
        deadline,
        responseDeadline,
        suggestedThrough,
        minExtensionMin,
        action: 'Extend commitment or decline so dispatch can coordinate alternatives',
      }
    }
    if (a?.status === 'accepted' && deadline != null) {
      if (margin != null && margin < 0) {
        return {
          status: 'reconfirm',
          coverage: 'BREACH',
          sourceTier,
          margin,
          deadline,
          responseDeadline,
          suggestedThrough,
          minExtensionMin,
          action: 'Extend commitment or decline',
        }
      }
      const coverage: CoverageBand = margin != null && margin <= 2 ? 'TIGHT' : 'COVERED'
      return {
        status: 'confirmed',
        coverage,
        sourceTier,
        margin,
        deadline,
        responseDeadline,
        suggestedThrough,
        minExtensionMin,
        action:
          coverage === 'TIGHT'
            ? 'Tight buffer — monitor or extend'
            : 'Commitment covers projected arrival',
      }
    }
    if (a?.status === 'received') {
      return {
        status: 'provisional',
        coverage: 'UNCONFIRMED',
        sourceTier,
        margin,
        deadline,
        responseDeadline,
        suggestedThrough,
        minExtensionMin,
        missingReason: 'Receipt acknowledged; awaiting commitment',
        action: 'Accept or decline pre-alert',
      }
    }
    return {
      status: 'provisional',
      coverage: 'UNCONFIRMED',
      sourceTier,
      margin,
      deadline,
      responseDeadline,
      suggestedThrough,
      minExtensionMin,
      missingReason: earliest != null ? 'Pre-alert sent; awaiting desk reply' : 'No active route ETA',
      action: 'Acknowledge and accept or decline',
    }
  })()

  return (
    <div className="ia-desk-layout">
      <style>{`
        .ia-desk-layout {
          padding-bottom: 12px;
          min-width: 0;
          max-width: 100%;
          overflow-x: clip;
        }
        .ia-desk-grid {
          padding-bottom: 84px;
          align-items: start;
        }
        .ia-local-checklist {
          scroll-margin-bottom: 96px;
        }
        .ia-desk-primary-actions,
        .ia-desk-secondary-actions {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }
        .ia-desk-secondary-actions {
          flex: 1 1 280px;
          padding-left: 12px;
          margin-left: 4px;
          border-left: 1px solid var(--border, #d5dfda);
        }
        .ia-desk-section-kicker {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--muted, #51615c);
          margin-top: 4px;
        }
        .ia-quick-steppers {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ia-stepper-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 7px 10px;
          border-radius: 10px;
          border: 1px solid var(--border, #d5dfda);
          background: #f8faf9;
          min-width: 0;
        }
        .ia-stepper-label {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          font-size: 13px;
          font-weight: 600;
          color: var(--forest, #123b3a);
        }
        .ia-stepper-label span {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .ia-status-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          flex: 0 0 7px;
          background: #94a3b8;
        }
        .ia-status-dot.is-fresh {
          background: #0f7a52;
        }
        .ia-status-dot.is-stale {
          background: #c27803;
        }
        .ia-stepper-controls {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex: 0 0 auto;
        }
        .ia-stepper-btn {
          width: 32px;
          height: 32px;
          padding: 0;
          border-radius: 8px;
          border: 1.5px solid #bfd0c9;
          background: #ffffff;
          color: #123b3a;
          font-size: 18px;
          font-weight: 700;
          line-height: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease, transform 80ms ease;
        }
        .ia-stepper-btn:hover:not(:disabled) {
          background: #e7f0ec;
          border-color: #123b3a;
        }
        .ia-stepper-btn:active:not(:disabled) {
          transform: scale(0.95);
        }
        .ia-stepper-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .ia-stepper-count {
          min-width: 24px;
          text-align: center;
          font-size: 16px;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          color: #123b3a;
        }
        .ia-toggle-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 6px;
        }
        .ia-toggle-pill {
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 4px;
          min-width: 0;
          min-height: 34px;
          padding: 5px 8px;
          border-radius: 999px;
          border: 1.5px solid #b7791f;
          background: #fdf4e3;
          color: #8a5a12;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 120ms ease, border-color 120ms ease, color 120ms ease, transform 80ms ease;
        }
        .ia-toggle-pill:hover:not(:disabled) {
          border-color: #8a5a12;
          background: #faeccd;
        }
        .ia-toggle-pill:active:not(:disabled) {
          transform: scale(0.97);
        }
        .ia-toggle-pill.is-on {
          background: #fafaf6;
          border: 1px solid #cbd5d1;
          color: #123b3a;
        }
        .ia-toggle-pill.is-on:hover:not(:disabled) {
          border-color: #123b3a;
          background: #f1f6f3;
        }
        .ia-toggle-pill:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .ia-toggle-name {
          white-space: nowrap;
        }
        .ia-toggle-state {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.04em;
          flex: 0 0 auto;
          padding: 1px 5px;
          border-radius: 999px;
          background: #f6e0b5;
          color: #6b450b;
        }
        .ia-toggle-pill.is-on .ia-toggle-state {
          background: #e3f4ec;
          color: #0f6242;
        }
        .ia-desk-accept-btn {
          background: #0f7a52;
          border-color: #0f7a52;
          color: #ffffff;
        }
        .ia-desk-accept-btn:hover:not(:disabled) {
          background: #0b6342;
          border-color: #0b6342;
        }
        .ia-desk-accept-btn:disabled {
          opacity: 0.48;
        }
        .ia-desk-danger-btn {
          background: #c8332b;
          border-color: #c8332b;
          color: #ffffff;
        }
        .ia-desk-danger-btn:hover:not(:disabled) {
          background: #a92821;
          border-color: #a92821;
        }
        .ia-desk-danger-btn:disabled {
          opacity: 0.45;
        }
        .ia-desk-withdraw-btn {
          background: #fff5f5;
          border: 1.5px solid #c8332b;
          color: #c8332b;
          font-weight: 600;
        }
        .ia-desk-withdraw-btn:hover:not(:disabled) {
          background: #fee2e2;
        }
        .ia-desk-withdraw-btn:disabled {
          opacity: 0.45;
        }
        .ia-desk-committed-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          background: #dcfce7;
          border: 1px solid #16a34a;
          color: #14532d;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.01em;
          white-space: nowrap;
        }
        @media (max-width: 900px) {
          .ia-desk-secondary-actions {
            flex: 1 1 100%;
            padding-left: 0;
            margin-left: 0;
            padding-top: 8px;
            border-left: 0;
            border-top: 1px solid var(--border-subtle, #e5ebe8);
          }
        }
        @media (max-width: 390px) {
          .ia-toggle-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
      {/* Strictly scoped facility header */}
      <div className="ia-subbar">
        <div className="ia-subbar-left">
          <span className="ia-chip ia-chip-tier">{facilityLabel}</span>
          <span className="ia-muted" style={{ fontSize: 12.5 }}>
            Scoped strictly to {facilityLabel} — other hospitals&apos; routes, alerts, and fleet queues are hidden.
          </span>
        </div>
        <div className="ia-subbar-actions">
          {deskIds.map((id) => (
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

              {live && a && (
                <WindowBar
                  now={v.now}
                  destination={facility}
                  journey={v.journey}
                  alert={a}
                  earliest={v.eta?.[0] ?? null}
                  latest={v.eta?.[1] ?? null}
                  windowState={deskWindowState}
                  compact
                />
              )}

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
                background: 'var(--surface-soft, #f8f8f5)',
                border: '1px solid var(--line, rgba(15, 36, 32, 0.10))',
                borderRadius: 10,
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: 18,
                flexWrap: 'wrap',
              }}
            >
              <img
                src="/assets/empty-desk.webp"
                alt=""
                aria-hidden="true"
                style={{
                  maxWidth: 190,
                  width: '100%',
                  height: 'auto',
                  borderRadius: 10,
                  opacity: 0.92,
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                <strong style={{ color: 'var(--forest)', display: 'block', marginBottom: 4 }}>
                  Waiting for dispatch pre-alert
                </strong>
                <p className="ia-muted">
                  When dispatch approves {facilityLabel}, the inbound ETA band, required clinical
                  resources, and response deadline will appear here. Use the readiness panel on the
                  right to keep your reported capacity fresh.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Zone 3: Readiness Update & Collapsible 20-Resource Catalogue */}
        <section className="ia-card" aria-label="Facility readiness">
          <h2>Facility readiness</h2>
          <p className="ia-muted" style={{ fontSize: 12 }}>
            Gross counts are reported before active case claims are deducted. Every tap writes live (30 min horizon).
          </p>

          {stepperResources.length > 0 && (
            <>
              <div className="ia-desk-section-kicker">
                <span>10-second quick update</span>
                <span>Gross</span>
              </div>
              <div className="ia-quick-steppers" role="group" aria-label="10-second quick update">
                {stepperResources.map((r) => {
                  const obs = f?.observations.find((o) => o.resource === r)
                  const currentCount = obs?.count ?? 0
                  const fresh = Boolean(obs && obs.freshUntil > v.now)
                  const statusTitle = fresh ? 'Fresh' : obs ? 'Stale' : 'Not reported'
                  return (
                    <div key={r} className="ia-stepper-row">
                      <div className="ia-stepper-label" title={`${resourceLabel(r)} · ${statusTitle}`}>
                        <i
                          aria-hidden="true"
                          className={
                            'ia-status-dot' +
                            (fresh ? ' is-fresh' : obs ? ' is-stale' : '')
                          }
                        />
                        <span>{resourceShort(r)}</span>
                      </div>
                      <div className="ia-stepper-controls">
                        <button
                          type="button"
                          className="ia-stepper-btn"
                          aria-label={`Decrease ${resourceLabel(r)}`}
                          disabled={closed || currentCount <= 0}
                          onClick={() =>
                            send({
                              type: 'readiness',
                              facility,
                              resource: r,
                              count: Math.max(0, currentCount - 1),
                              until: v.now + 30 * MIN,
                            })
                          }
                        >
                          −
                        </button>
                        <span className="ia-stepper-count" aria-live="polite">
                          {currentCount}
                        </span>
                        <button
                          type="button"
                          className="ia-stepper-btn"
                          aria-label={`Increase ${resourceLabel(r)}`}
                          disabled={closed || currentCount >= 100}
                          onClick={() =>
                            send({
                              type: 'readiness',
                              facility,
                              resource: r,
                              count: Math.min(100, currentCount + 1),
                              until: v.now + 30 * MIN,
                            })
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {toggleResources.length > 0 && (
            <>
              <div className="ia-desk-section-kicker" style={{ marginTop: 8 }}>
                <span>Equipment &amp; specialists</span>
                <span>Tap to toggle</span>
              </div>
              <div className="ia-toggle-grid" role="group" aria-label="Equipment and specialists">
                {toggleResources.map((r) => {
                  const obs = f?.observations.find((o) => o.resource === r)
                  const isOn = (obs?.count ?? 0) > 0
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={isOn}
                      title={`${resourceLabel(r)}: ${isOn ? 'ON' : 'OFF'} (click to set ${isOn ? 0 : 1})`}
                      className={'ia-toggle-pill' + (isOn ? ' is-on' : '')}
                      disabled={closed}
                      onClick={() =>
                        send({
                          type: 'readiness',
                          facility,
                          resource: r,
                          count: isOn ? 0 : 1,
                          until: v.now + 30 * MIN,
                        })
                      }
                    >
                      <span className="ia-toggle-name">{SHORT_CAP_LABELS[r] ?? resourceShort(r)}</span>
                      <span className="ia-toggle-state">{isOn ? 'ON' : 'OFF'}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          <details className="ia-catalogue-drawer" style={{ marginTop: 8 }}>
            <summary>Custom resource / horizon update</summary>
            <div className="ia-form-col" style={{ marginTop: 10 }}>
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
          </details>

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
        <div className="ia-desk-primary-actions">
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
            className="ia-btn-primary ia-desk-accept-btn"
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

          {a?.status === 'accepted' && !closed && (
            <span className="ia-desk-committed-badge" role="status">
              ✓ Committed
            </span>
          )}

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
        </div>

        <div className="ia-desk-secondary-actions" role="group" aria-label="Decline, withdraw, or refuse">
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
            className="ia-btn-danger ia-desk-danger-btn"
            disabled={closed || !live || a?.status === 'accepted'}
            onClick={() =>
              send({ type: 'decline', facility, alertId: a?.id, reason: declineReason })
            }
          >
            Decline
          </button>

          <button
            type="button"
            className="ia-btn-sm ia-desk-withdraw-btn"
            disabled={closed || !live || a?.until == null}
            onClick={() => send({ type: 'withdraw', facility, alertId: a?.id })}
          >
            Withdraw
          </button>

          {atDoor && (
            <button
              type="button"
              className="ia-btn-danger ia-desk-danger-btn"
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
        </div>
      </footer>
    </div>
  )
}
