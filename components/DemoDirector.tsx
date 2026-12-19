'use client'

import { useEffect, useRef, useState } from 'react'
import { MIN, START } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { formatMargin } from './WindowBar'

type StepDef = {
  title: string
  expected: string
  note: string
}

const STEPS: StepDef[] = [
  {
    title: '1 · Approve B & Desk B accepts (+3 min)',
    expected: 'B · Sion COVERED (+3 min)',
    note: 'Ready — next: Approve B. A · BKC has 0 slots; B accepts through 17:16 covering 17:13.',
  },
  {
    title: '2 · Flood at 17:04 (−5 min BREACH)',
    expected: 'B · Sion BREACH (−5 min)',
    note: 'Kurla low road floods at Jct; detour via LBS Marg pushes B ETA to 17:21 (−5 min).',
  },
  {
    title: '3 · Desk B declines extension',
    expected: 'Claim released; C proposed',
    note: 'B cannot extend past 17:16 (or retains B if extended). Never silently reroutes.',
  },
  {
    title: '4 · Approve C & Desk C accepts (+7 min)',
    expected: 'C · Chembur COVERED (+7 min)',
    note: 'Operator approves diversion to C; Desk C accepts through 17:25 covering 17:18.',
  },
  {
    title: '5 · Drive route & arrive',
    expected: 'Arrived at destination',
    note: 'Advances simulation across every remaining route leg (J → C or J → L → B), then arrives.',
  },
  {
    title: '6 · Record handoff',
    expected: 'Handoff complete; claims consumed',
    note: 'Crew completes factual handoff (or care-first exception if commitment is missing/expired).',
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
  if (v.journey === 'handoff') {
    return v.handoffException ? 'Care-first exception recorded' : 'Handoff complete; claims consumed'
  }
  if (v.journey === 'cancelled') return 'Case cancelled'
  const w = v.decision?.window
  if (!w) return `v${v.version} · ${v.journey}`
  const dest = v.destination ?? 'none'
  return `${dest} · ${w.coverage} (${formatMargin(w.margin)}) · ${v.journey}`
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
  const [busy, setBusy] = useState(false)
  const [observed, setObserved] = useState<string | null>(() => summarizeObserved(v))
  const [errorNote, setErrorNote] = useState<string | null>(null)
  const runningRef = useRef(false)
  const syncedEpochRef = useRef<string | undefined>(v?.epoch)
  const didMountSyncRef = useRef(false)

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

  const resetFixture = async () => {
    if (runningRef.current) return
    runningRef.current = true
    setPlaying(false)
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
          await apiPost({
            role: 'desk',
            type: 'accept',
            caseId,
            version: b.version,
            epoch: b.epoch,
            key: `${tag}-accB`,
            facility: 'B',
            alertId: b.alert.id,
            until: START + 16 * MIN,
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
            `B extended (${formatMargin(d.decision?.window.margin)} ${d.decision?.window.coverage}) — keeping B via J → L → B`,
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
            `B extended (${formatMargin(d.decision?.window.margin)} ${d.decision?.window.coverage}) — keeping B via J → L → B`,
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
            await apiPost({
              role: 'desk',
              type: 'accept',
              caseId,
              version: c.version,
              epoch: c.epoch,
              key: `${tag}-accC`,
              facility: 'C',
              alertId: c.alert.id,
              until: START + 25 * MIN,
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
            ? 'Care-first exception recorded'
            : crew.journey === 'handoff'
              ? 'Handoff complete; claims consumed'
              : `Journey is ${crew.journey}`,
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

  useEffect(() => {
    if (!playing || busy || busyExternal || isTerminal) return
    const timer = setTimeout(() => {
      if (!runningRef.current) void runStep(liveStep)
    }, speed === 2 ? 900 : 1800)
    return () => clearTimeout(timer)
  }, [playing, liveStep, speed, busy, busyExternal, isTerminal])

  useEffect(() => {
    if (isTerminal && playing) setPlaying(false)
  }, [isTerminal, playing])

  const current = STEPS[Math.min(displayStep, STEPS.length - 1)]

  return (
    <aside className="ia-director-bar" aria-label="Demo Director">
      <style>{`
        .aw-dd-readout {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          font-size: 12px;
          color: #dbe8e4;
          margin-top: 2px;
        }
        .aw-dd-readout strong {
          color: #ffffff;
          font-weight: 650;
        }
        .aw-dd-err {
          color: #ffd0cc;
          font-size: 12px;
          font-weight: 600;
        }
      `}</style>
      <div className="ia-director-info">
        <span className="ia-chip ia-chip-ok" style={{ alignSelf: 'flex-start' }}>
          DEMO DIRECTOR · {busy || !v ? 'STEP' : 'LIVE STAGE'}{' '}
          {Math.min(displayStep + 1, STEPS.length)}/{STEPS.length} (Simulated actors)
        </span>
        <strong>
          {isTerminal
            ? v?.journey === 'cancelled'
              ? '6 · Complete — Case cancelled'
              : '6 · Complete — Handoff recorded'
            : current.title}
        </strong>
        <div className="aw-dd-readout">
          <span>
            <strong>Expected:</strong> {current.expected}
          </span>
          <span>
            <strong>Observed:</strong> {observed ?? current.note}
          </span>
        </div>
        {errorNote && <span className="aw-dd-err">{errorNote}</span>}
      </div>
      <div className="ia-director-controls">
        <button
          type="button"
          disabled={controlsBusy || isTerminal}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          disabled={controlsBusy || isTerminal}
          onClick={() => void runStep(liveStep)}
        >
          Next step
        </button>
        <button
          type="button"
          disabled={controlsBusy}
          onClick={() => void resetFixture()}
        >
          Reset
        </button>
        <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}>
          {speed}×
        </button>
        <button type="button" className={split ? 'is-active' : ''} onClick={onToggleSplit}>
          {split ? 'Close split view' : 'Open split view'}
        </button>
        <button type="button" onClick={onClose}>
          Exit
        </button>
      </div>
    </aside>
  )
}
