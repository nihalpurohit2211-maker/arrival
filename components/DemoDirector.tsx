'use client'

import { useEffect, useRef, useState } from 'react'
import { MIN, START } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { formatMargin } from './WindowBar'
import { JOURNEY_LABELS, time } from './shared'

const fmtJourney = (journey: View['journey']) => JOURNEY_LABELS[journey] ?? journey
const fmtCaseId = (id: string) => id.toUpperCase()

type StepDef = {
  title: string
  expected: string
  note: string
}

const STEPS: StepDef[] = [
  {
    title: '1 · Approve Sion & accept window',
    expected: 'B · Sion covered (+3 min)',
    note: 'BKC has no open slot. Approve Sion so Desk B can commit through 17:16.',
  },
  {
    title: '2 · Trigger Kurla flood detour',
    expected: 'B · Sion breach (−5 min)',
    note: 'Flooding closes the low road and shifts Sion ETA past the committed window.',
  },
  {
    title: '3 · Resolve Desk B extension',
    expected: 'Claim released; diversion ready',
    note: 'Desk B declines the extension (or keeps Sion if extended). No silent reroute.',
  },
  {
    title: '4 · Divert to Chembur & accept',
    expected: 'C · Chembur covered (+7 min)',
    note: 'Approve diversion to Chembur so Desk C can commit a fresh arrival window.',
  },
  {
    title: '5 · Drive remaining route legs',
    expected: 'Arrived at destination',
    note: 'Steps through each open road leg before recording arrival at the door.',
  },
  {
    title: '6 · Complete factual handoff',
    expected: 'Handoff recorded',
    note: 'Crew logs arrival handoff, or a care-first exception if no window is active.',
  },
]

function deriveStepFromView(v: View): number {
  if (v.journey === 'handoff' || v.journey === 'cancelled') return 5
  if (v.journey === 'arrived') return 5
  const flooded = Boolean(v.roads?.closed?.includes('flood'))
  if (v.destination === 'B' && v.alert?.status === 'accepted' && flooded) {
    // Alternative branch: Desk B extended past 17:21 after the flood
    return 4
  }
  if (v.destination === 'C') {
    // C accepted is step 5; C approved / pre-alerted but not yet accepted is still step 4.
    return v.alert?.status === 'accepted' ? 4 : 3
  }
  if (v.alert?.status === 'declined' || v.decision?.window.coverage === 'DECLINED') return 3
  if (
    flooded ||
    v.alert?.status === 'reconfirm' ||
    v.decision?.window.coverage === 'BREACH'
  ) {
    return 2
  }
  if (v.destination === 'B' && v.alert?.status === 'accepted') return 1
  return 0
}

function summarizeObserved(v: View | undefined): string | null {
  if (!v) return null
  const cid = fmtCaseId(v.caseId)
  if (v.journey === 'handoff') {
    return `${cid} · ${v.handoffException ? 'Care-first exception recorded' : 'Handed over; claims consumed'}`
  }
  if (v.journey === 'cancelled') return `${cid} · Cancelled`
  const w = v.decision?.window
  if (!w) return `${cid} · v${v.version} · ${fmtJourney(v.journey)}`
  const dest = v.destination ?? 'None'
  return `${cid} · ${dest} · ${w.coverage} (${formatMargin(w.margin)}) · ${fmtJourney(v.journey)}`
}

async function apiGet(query: string): Promise<View> {
  const res = await fetch('/api?' + query, { cache: 'no-store' })
  if (!res.ok) throw new Error('GET failed: ' + res.status)
  return res.json()
}

async function apiPost(body: Record<string, unknown>) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'POST failed: ' + res.status)
  return data
}

export function DemoDirector({
  v,
  caseId,
  split,
  onToggleSplit,
  onRefresh,
  onClose,
  busyExternal = false,
}: {
  v?: View
  caseId: string
  split: boolean
  onToggleSplit: () => void
  onRefresh: () => Promise<void>
  onClose: () => void
  busyExternal?: boolean
}) {
  const [stepIndex, setStepIndex] = useState<number>(() => (v ? deriveStepFromView(v) : 0))
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 2>(1)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [busy, setBusy] = useState(false)
  const [observed, setObserved] = useState<string | null>(() => summarizeObserved(v))
  const [errorNote, setErrorNote] = useState<string | null>(null)
  const runningRef = useRef(false)
  const syncedEpochRef = useRef<string | undefined>(v?.epoch)
  const didMountSyncRef = useRef(false)
  const runStepRef = useRef<(idx: number) => Promise<void>>(async () => {})
  const resetFixtureRef = useRef<() => Promise<void>>(async () => {})

  // Derive stepIndex from live server state on mount and whenever epoch changes
  useEffect(() => {
    if (v) {
      if (!didMountSyncRef.current || syncedEpochRef.current !== v.epoch) {
        didMountSyncRef.current = true
        syncedEpochRef.current = v.epoch
        setStepIndex(deriveStepFromView(v))
        setObserved(summarizeObserved(v))
        setErrorNote(null)
      }
      return
    }
    if (didMountSyncRef.current) return
    didMountSyncRef.current = true
    let active = true
    void apiGet(`role=dispatch&caseId=${caseId}`)
      .then((snap) => {
        if (!active) return
        syncedEpochRef.current = snap.epoch
        setStepIndex(deriveStepFromView(snap))
        setObserved(summarizeObserved(snap))
      })
      .catch(() => {
        // leave default step 0 if initial fetch fails
      })
    return () => {
      active = false
    }
  }, [v, v?.epoch, caseId])

  // Keep stepIndex and observed state synced with live server state (including same-epoch external actions)
  useEffect(() => {
    if (!v || busy || runningRef.current) return
    setStepIndex(deriveStepFromView(v))
    setObserved(summarizeObserved(v))
    if (!didMountSyncRef.current || syncedEpochRef.current !== v.epoch) {
      didMountSyncRef.current = true
      syncedEpochRef.current = v.epoch
      setErrorNote(null)
    }
  }, [v, busy])

  const isTerminal = v?.journey === 'handoff' || v?.journey === 'cancelled'
  const controlsBusy = busy || busyExternal
  // N-04: derive the displayed stage from the live view whenever a scripted step is not running.
  const liveStep = v ? deriveStepFromView(v) : stepIndex
  const displayStep = busy ? stepIndex : liveStep

  const canAltBranchB =
    Boolean(v) &&
    v!.destination === 'B' &&
    v!.journey === 'enroute' &&
    (v!.alert?.status === 'reconfirm' || v!.decision?.window.coverage === 'BREACH')

  const altBranchUntil =
    v?.decision?.window.suggestedThrough ??
    (v?.eta?.[1] != null ? v.eta[1] + 2 * MIN : START + 23 * MIN)

  const runAltBranchExtendB = async () => {
    if (runningRef.current) return
    runningRef.current = true
    setPlaying(false)
    setBusy(true)
    setErrorNote(null)
    try {
      const tag = `dd-${Date.now()}-extB`
      const dBefore = await apiGet(`role=dispatch&caseId=${caseId}`)
      let b = await apiGet(`role=desk&facility=B&caseId=${caseId}`)
      if (!b.alert || b.destination !== 'B') {
        throw new Error('Facility B has no active breach alert to extend.')
      }
      if (b.alert.status === 'sent') {
        await apiPost({
          role: 'desk',
          type: 'ack',
          caseId,
          version: b.version,
          epoch: b.epoch,
          key: `${tag}-ack`,
          facility: 'B',
          alertId: b.alert.id,
        })
        b = await apiGet(`role=desk&facility=B&caseId=${caseId}`)
      }
      const targetUntil =
        dBefore.decision?.window.suggestedThrough ??
        Math.max(b.alert?.until ?? 0, (b.eta?.[1] ?? b.now + 17 * MIN) + 2 * MIN)
      await apiPost({
        role: 'desk',
        type: 'accept',
        caseId,
        version: b.version,
        epoch: b.epoch,
        key: `${tag}-acc`,
        facility: 'B',
        alertId: b.alert!.id,
        until: targetUntil,
      })
      const dAfter = await apiGet(`role=dispatch&caseId=${caseId}`)
      setObserved(
        `${fmtCaseId(caseId)} · B extended to ${time(targetUntil)} (${formatMargin(dAfter.decision?.window.margin)} ${dAfter.decision?.window.coverage ?? ''}) · En route`,
      )
      await onRefresh()
      setStepIndex(4)
    } catch (e) {
      setErrorNote(e instanceof Error ? e.message : 'Extension branch failed')
    } finally {
      runningRef.current = false
      setBusy(false)
    }
  }

  const resetFixture = async () => {
    if (runningRef.current) return
    runningRef.current = true
    setPlaying(false)
    setElapsedSec(0)
    setBusy(true)
    setErrorNote(null)
    try {
      const tag = `dd-${Date.now()}-reset`
      const cur = await apiGet(`role=simulation&caseId=${caseId}`)
      await apiPost({
        role: 'simulation',
        type: 'reset',
        caseId,
        version: cur.version,
        epoch: cur.epoch,
        key: tag,
        scenario: 'normal',
      })
      await onRefresh()
      setStepIndex(0)
      setObserved('Ready — next: Approve B')
    } catch (e) {
      setErrorNote(e instanceof Error ? e.message : 'Reset failed')
    } finally {
      runningRef.current = false
      setBusy(false)
    }
  }

  const runStep = async (idx: number) => {
    if (runningRef.current) return
    runningRef.current = true
    setBusy(true)
    setErrorNote(null)
    try {
      const tag = `dd-${Date.now()}-${idx}`
      let nextIdx = Math.min(STEPS.length - 1, idx + 1)

      if (idx === 0) {
        let d = await apiGet(`role=dispatch&caseId=${caseId}`)
        if (!d.destination) {
          await apiPost({
            role: 'dispatch',
            type: 'approve',
            caseId,
            version: d.version,
            epoch: d.epoch,
            key: `${tag}-appB`,
            facility: 'B',
          })
        }
        let b = await apiGet(`role=desk&facility=B&caseId=${caseId}`)
        if (b.alert?.status === 'sent') {
          await apiPost({
            role: 'desk',
            type: 'ack',
            caseId,
            version: b.version,
            epoch: b.epoch,
            key: `${tag}-ackB`,
            facility: 'B',
            alertId: b.alert.id,
          })
          b = await apiGet(`role=desk&facility=B&caseId=${caseId}`)
        }
        if (b.alert && ['received', 'sent'].includes(b.alert.status)) {
          const untilB = Math.max(START + 16 * MIN, (b.eta?.[1] ?? b.now + 13 * MIN) + 3 * MIN)
          await apiPost({
            role: 'desk',
            type: 'accept',
            caseId,
            version: b.version,
            epoch: b.epoch,
            key: `${tag}-accB`,
            facility: 'B',
            alertId: b.alert.id,
            until: untilB,
          })
        }
        d = await apiGet(`role=dispatch&caseId=${caseId}`)
        setObserved(
          `B margin ${formatMargin(d.decision?.window.margin)} (${d.decision?.window.coverage ?? '—'})`,
        )
        nextIdx = 1
      } else if (idx === 1) {
        const sim = await apiGet(`role=simulation&caseId=${caseId}`)
        if (!sim.roads?.closed?.includes('flood')) {
          await apiPost({
            role: 'simulation',
            type: 'flood',
            caseId,
            version: sim.version,
            epoch: sim.epoch,
            key: `${tag}-flood`,
          })
        }
        const d = await apiGet(`role=dispatch&caseId=${caseId}`)
        setObserved(
          `B margin ${formatMargin(d.decision?.window.margin)} (${d.decision?.window.coverage ?? '—'})`,
        )
        nextIdx = 2
      } else if (idx === 2) {
        const d = await apiGet(`role=dispatch&caseId=${caseId}`)
        // Alternative branch: Desk B already extended past the flood detour (do NOT decline / throw 409!)
        if (
          d.destination === 'B' &&
          d.alert?.status === 'accepted' &&
          d.roads?.closed?.includes('flood')
        ) {
          setObserved(
            `${fmtCaseId(caseId)} · B extended (${formatMargin(d.decision?.window.margin)} ${d.decision?.window.coverage}) — keeping B · Sion via Kurla Jct → LBS Marg → B · Sion`,
          )
          nextIdx = 4
        } else {
          const b = await apiGet(`role=desk&facility=B&caseId=${caseId}`)
          if (b.alert && b.alert.status !== 'declined' && b.alert.status !== 'accepted') {
            await apiPost({
              role: 'desk',
              type: 'decline',
              caseId,
              version: b.version,
              epoch: b.epoch,
              key: `${tag}-decB`,
              facility: 'B',
              alertId: b.alert.id,
              reason: 'Unable to extend past 17:16',
            })
          }
          setObserved('B declined extension; claim released')
          nextIdx = 3
        }
      } else if (idx === 3) {
        let d = await apiGet(`role=dispatch&caseId=${caseId}`)
        // Alternative branch check again in case user reached step 4 with B extended
        if (
          d.destination === 'B' &&
          d.alert?.status === 'accepted' &&
          d.roads?.closed?.includes('flood')
        ) {
          setObserved(
            `${fmtCaseId(caseId)} · B extended (${formatMargin(d.decision?.window.margin)} ${d.decision?.window.coverage}) — keeping B · Sion via Kurla Jct → LBS Marg → B · Sion`,
          )
          nextIdx = 4
        } else {
          if (d.destination !== 'C') {
            await apiPost({
              role: 'dispatch',
              type: 'approve',
              caseId,
              version: d.version,
              epoch: d.epoch,
              key: `${tag}-appC`,
              facility: 'C',
            })
          }
          let c = await apiGet(`role=desk&facility=C&caseId=${caseId}`)
          if (c.alert?.status === 'sent') {
            await apiPost({
              role: 'desk',
              type: 'ack',
              caseId,
              version: c.version,
              epoch: c.epoch,
              key: `${tag}-ackC`,
              facility: 'C',
              alertId: c.alert.id,
            })
            c = await apiGet(`role=desk&facility=C&caseId=${caseId}`)
          }
          if (c.alert && c.alert.status !== 'accepted') {
            const untilC = Math.max(START + 25 * MIN, (c.eta?.[1] ?? c.now + 14 * MIN) + 7 * MIN)
            await apiPost({
              role: 'desk',
              type: 'accept',
              caseId,
              version: c.version,
              epoch: c.epoch,
              key: `${tag}-accC`,
              facility: 'C',
              alertId: c.alert.id,
              until: untilC,
            })
          }
          d = await apiGet(`role=dispatch&caseId=${caseId}`)
          setObserved(
            `C margin ${formatMargin(d.decision?.window.margin)} (${d.decision?.window.coverage ?? '—'})`,
          )
          nextIdx = 4
        }
      } else if (idx === 4) {
        // Multi-leg travel loop (capped at 6 iterations) so J -> L -> B or K -> J -> C advance fully
        let sim = await apiGet(`role=simulation&caseId=${caseId}`)
        let legs = 0
        while (sim.journey === 'enroute' && sim.route?.edges.length && legs < 6) {
          legs += 1
          await apiPost({
            role: 'simulation',
            type: 'travel',
            caseId,
            version: sim.version,
            epoch: sim.epoch,
            key: `${tag}-travel-${legs}`,
          })
          sim = await apiGet(`role=simulation&caseId=${caseId}`)
        }
        const canArrive =
          Boolean(sim.destination) &&
          (sim.position === sim.destination || sim.route?.edges.length === 0)
        if (!canArrive) {
          setPlaying(false)
          const blocked = sim.decision?.window.status === 'no_route' || !sim.route
          setErrorNote(
            blocked
              ? `Route blocked from ${sim.position ?? 'current position'} to ${sim.destination ?? 'destination'}. Reopen a road or divert before recording arrival.`
              : `Stopped before arrival: unit is still at ${sim.position ?? 'current position'} with ${sim.route?.edges.length ?? 0} leg(s) remaining.`,
          )
          await onRefresh()
          setStepIndex(4)
          return
        }
        const crew = await apiGet(`role=crew&caseId=${caseId}`)
        if (crew.journey === 'enroute' && crew.destination) {
          await apiPost({
            role: 'crew',
            type: 'arrive',
            caseId,
            version: crew.version,
            epoch: crew.epoch,
            key: `${tag}-arr`,
          })
        }
        const after = await apiGet(`role=crew&caseId=${caseId}`)
        setObserved(
          `Arrived at ${after.destination ?? 'destination'} after ${legs} leg${legs === 1 ? '' : 's'}`,
        )
        nextIdx = 5
      } else if (idx === 5) {
        let crew = await apiGet(`role=crew&caseId=${caseId}`)
        if (crew.journey === 'arrived') {
          const w = crew.decision?.window
          const confirmed = w?.coverage === 'COVERED' || w?.coverage === 'TIGHT'
          await apiPost({
            role: 'crew',
            type: 'handoff',
            caseId,
            version: crew.version,
            epoch: crew.epoch,
            key: `${tag}-hand`,
            ...(!confirmed ? { reason: 'No desk acceptance recorded' } : {}),
          })
          crew = await apiGet(`role=crew&caseId=${caseId}`)
        }
        setObserved(
          crew.handoffException
            ? `${fmtCaseId(caseId)} · Care-first exception recorded`
            : crew.journey === 'handoff'
              ? `${fmtCaseId(caseId)} · Handed over; claims consumed`
              : `${fmtCaseId(caseId)} · ${fmtJourney(crew.journey)}`,
        )
        setPlaying(false)
        nextIdx = 5
      }

      await onRefresh()
      setStepIndex(nextIdx)
    } catch (e) {
      setPlaying(false)
      setErrorNote(e instanceof Error ? e.message : 'Step failed')
    } finally {
      runningRef.current = false
      setBusy(false)
    }
  }

  runStepRef.current = runStep
  resetFixtureRef.current = resetFixture

  useEffect(() => {
    if (!playing || busy || busyExternal || isTerminal) return
    const timer = setTimeout(() => {
      if (!runningRef.current) void runStepRef.current(liveStep)
    }, speed === 2 ? 900 : 1800)
    return () => clearTimeout(timer)
  }, [playing, liveStep, speed, busy, busyExternal, isTerminal])

  useEffect(() => {
    if (isTerminal && playing) setPlaying(false)
  }, [isTerminal, playing])

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setElapsedSec((s) => s + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [playing])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target) {
        if (target.isContentEditable) return
        const tag = target.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A'
        ) {
          return
        }
        if (target.closest?.('input, textarea, select, button, a, [contenteditable="true"]')) {
          return
        }
      }
      if (e.code === 'Space') {
        if (controlsBusy || isTerminal) return
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === 'n' || e.key === 'N') {
        if (controlsBusy || isTerminal) return
        e.preventDefault()
        void runStepRef.current(liveStep)
      } else if (e.key === 'r' || e.key === 'R') {
        if (controlsBusy) return
        e.preventDefault()
        void resetFixtureRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [controlsBusy, isTerminal, liveStep])

  const formattedElapsed = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`

  const current = STEPS[Math.min(displayStep, STEPS.length - 1)]

  return (
    <aside className="ia-director-bar aw-dd-bar" aria-label="Demo Director">
      <style>{`
        .aw-dd-bar {
          margin-top: 0;
          padding: 7px 12px;
          border-radius: 10px;
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 5px;
          box-shadow: var(--shadow-md);
        }
        .aw-dd-row-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .aw-dd-title-group {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .aw-dd-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(95, 211, 162, 0.18);
          border: 1px solid rgba(95, 211, 162, 0.42);
          color: #9bf0c9;
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          white-space: nowrap;
        }
        .aw-dd-pills {
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }
        .aw-dd-pill {
          width: 18px;
          height: 18px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 700;
          background: rgba(255, 255, 255, 0.12);
          color: rgba(255, 255, 255, 0.68);
          border: 1px solid rgba(255, 255, 255, 0.18);
        }
        .aw-dd-pill.is-done {
          background: rgba(95, 211, 162, 0.28);
          border-color: rgba(95, 211, 162, 0.55);
          color: #d7fcec;
        }
        .aw-dd-pill.is-current {
          background: #ffffff;
          border-color: #ffffff;
          color: #123b3a;
        }
        .aw-dd-title {
          font-size: 13px;
          font-weight: 700;
          color: #ffffff;
          white-space: nowrap;
        }
        .aw-dd-controls {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: nowrap;
          flex-shrink: 0;
        }
        .aw-dd-controls button {
          min-height: 27px;
          padding: 2px 9px;
          font-size: 12px;
          border-radius: 6px;
        }
        .aw-dd-row-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 4px 8px;
          border-radius: 7px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          font-size: 11.5px;
          color: #dbe8e4;
        }
        .aw-dd-readout {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px 14px;
          min-width: 0;
        }
        .aw-dd-readout strong {
          color: #ffffff;
          font-weight: 650;
        }
        .aw-dd-branch-btn {
          background: #fdf4e3 !important;
          color: #6b450b !important;
          border: 1px solid #ebd2a4 !important;
          min-height: 25px !important;
          padding: 2px 9px !important;
          font-size: 11.5px !important;
          font-weight: 700 !important;
          border-radius: 6px !important;
          white-space: nowrap;
        }
        .aw-dd-branch-btn:hover:not(:disabled) {
          background: #faeccd !important;
          border-color: #d6b274 !important;
        }
        .aw-dd-timer {
          display: inline-flex;
          align-items: center;
          padding: 2px 7px;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #e6f3ee;
          font-size: 11.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.03em;
          white-space: nowrap;
        }
        .aw-dd-err {
          color: #ffd0cc;
          font-size: 11.5px;
          font-weight: 600;
        }
        @media (max-width: 820px) {
          .aw-dd-controls {
            flex-wrap: wrap;
          }
          .aw-dd-title {
            white-space: normal;
          }
        }
      `}</style>
      <div className="aw-dd-row-top">
        <div className="aw-dd-title-group">
          <span className="aw-dd-badge">Demo Director</span>
          <div className="aw-dd-pills" aria-label={`Stage ${Math.min(displayStep + 1, STEPS.length)} of ${STEPS.length}`}>
            {STEPS.map((s, i) => {
              const cls =
                i < displayStep || isTerminal
                  ? 'aw-dd-pill is-done'
                  : i === displayStep
                    ? 'aw-dd-pill is-current'
                    : 'aw-dd-pill'
              return (
                <span
                  key={s.title}
                  className={cls}
                  title={s.title}
                  aria-current={i === displayStep && !isTerminal ? 'step' : undefined}
                >
                  {i + 1}
                </span>
              )
            })}
          </div>
          <strong className="aw-dd-title">
            {isTerminal
              ? v?.journey === 'cancelled'
                ? '6 · Complete — Case cancelled'
                : '6 · Complete — Handoff recorded'
              : current.title}
          </strong>
        </div>

        <div className="ia-director-controls aw-dd-controls">
          <span
            className="aw-dd-timer"
            aria-label="Elapsed stage timer"
            title="Elapsed presentation timer (separate from simulated 17:00 IST clock)"
          >
            {formattedElapsed}
          </span>
          <button
            type="button"
            title={playing ? 'Pause playback (Space)' : 'Play demo sequence (Space)'}
            disabled={controlsBusy || isTerminal}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            aria-label="Next step"
            title="Next step (N)"
            disabled={controlsBusy || isTerminal}
            onClick={() => void runStep(liveStep)}
          >
            Step
          </button>
          <button
            type="button"
            title="Reset demo (R)"
            disabled={controlsBusy}
            onClick={() => void resetFixture()}
          >
            Reset
          </button>
          <button
            type="button"
            title="Playback speed"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
          >
            {speed}×
          </button>
          <button type="button" className={split ? 'is-active' : ''} onClick={onToggleSplit}>
            {split ? 'Hide split' : 'Split view'}
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <div className="aw-dd-row-bottom">
        <div className="aw-dd-readout">
          <span>
            <strong>Expected:</strong> {current.expected}
          </span>
          <span>
            <strong>Observed:</strong> {observed ?? current.note}
          </span>
          {errorNote && <span className="aw-dd-err">{errorNote}</span>}
        </div>
        {canAltBranchB && (
          <button
            type="button"
            className="aw-dd-branch-btn"
            disabled={controlsBusy}
            onClick={() => void runAltBranchExtendB()}
            title="Prove live that Arrival Window is not hardcoded to divert to C — Desk B can extend its commitment instead"
          >
            Alt branch: B extends to {time(altBranchUntil)}
          </button>
        )}
      </div>
    </aside>
  )
}
