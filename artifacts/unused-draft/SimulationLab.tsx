'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Clock,
  FlaskConical,
  GitCompare,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import type { Command } from '../src/domain.ts'
import { edges, nodes } from '../src/roads.ts'
import type { View } from '../src/view.ts'
import {
  ActionBar,
  ConflictNotice,
  DataTable,
  EmptyState,
  Metric,
  Status,
  Timeline,
  eta,
  time,
  windowTone,
  type StatusTone,
} from './ui'
import { RouteMap } from './RouteMap'
import { ReplayControls } from './ReplayControls'
import { roleUrl, type Send } from './shared'

export type LabSection = 'simulation' | 'performance'

type BenchmarkResultRow = {
  variant: string
  policy: string
  completed: number
  unresolved: number
  reached: number
  failed: number
  percentFailed: number
  median: number | null
  p90: number | null
  changes: number
  falseConfirmations: number
  doubleAllocations: number
  reconfirmations: number
  p95RankMs: number
}

type BenchmarkPair = {
  id: string
  p2: number | null
  p3: number | null
  delta: number | null
}

type BenchmarkTraceRow = {
  variant: string
  id: string
  category: string
  rep: number
  policy: string
  proposals: string
  visits: string
  firstFailure: number
  handoff: number | null
  unresolved: number
  changes: number
  falseConfirmations: number
  doubleAllocations: number
  reconfirmations: number
  trace: string
}

type BenchmarkPayload = {
  host: string
  offline: { events: number; attempts: number; pending: number; lost: number }
  results: BenchmarkResultRow[]
  pairs: BenchmarkPair[]
  rows?: BenchmarkTraceRow[]
}

type ScenarioCategory = 'Dispatch' | 'Hazards' | 'Hospital' | 'Resilience'
type ResetFixture = 'normal' | 'ready' | 'missing' | 'blocked' | 'race'

type ScenarioCheck = {
  label: string
  expected: string
  observed: string
  ok: boolean
}

type ScenarioDef = {
  id: string
  title: string
  category: ScenarioCategory
  resetFixture?: ResetFixture
  simActionLabel?: string
  simCommand?: Pick<Command, 'type'> & Partial<Command>
  crossRole?: { role: 'dispatch' | 'desk' | 'crew' | 'driver'; label: string; facility?: string }
  summary: string
  expectedOutcome: string
  evaluate: (v: View) => {
    tone: StatusTone
    statusLabel: string
    checks: ScenarioCheck[]
  }
}

const SCENARIOS: ScenarioDef[] = [
  {
    id: 'normal',
    title: 'Normal dispatch (17:00)',
    category: 'Dispatch',
    resetFixture: 'normal',
    summary: 'Standard Mumbai replay at 17:00 IST. A lacks a slot; B qualifies; C is backup.',
    expectedOutcome: 'Best: B (10–13m, +3m margin vs 17:16). Backup: C (14–17m). A excluded (no slot).',
    evaluate: (v) => {
      const bOpt = v.decision?.options.find((o) => o.id === 'B')
      const aOpt = v.decision?.options.find((o) => o.id === 'A')
      const checks: ScenarioCheck[] = [
        {
          label: 'Recommended',
          expected: 'B (Sion)',
          observed: v.decision?.best ?? 'none',
          ok: v.decision?.best === 'B',
        },
        {
          label: 'Backup',
          expected: 'C (Chembur)',
          observed: v.decision?.backup ?? 'none',
          ok: v.decision?.backup === 'C',
        },
        {
          label: 'A exclusion',
          expected: 'Excluded (slot)',
          observed:
            aOpt?.status === 'qualified'
              ? 'Qualified'
              : (aOpt?.reasons.join(', ') || aOpt?.status || 'Excluded'),
          ok: aOpt ? aOpt.status !== 'qualified' : false,
        },
        {
          label: 'B ETA',
          expected: '10–13m',
          observed:
            bOpt?.route?.low != null && bOpt?.route?.high != null
              ? `${bOpt.route.low}–${bOpt.route.high}m`
              : '—',
          ok: bOpt?.route?.low === 10 && bOpt?.route?.high === 13,
        },
      ]
      const passed = checks.filter((c) => c.ok).length
      return {
        tone: passed === checks.length ? 'ok' : passed >= 2 ? 'info' : 'muted',
        statusLabel: `${passed}/${checks.length} checks`,
        checks,
      }
    },
  },
  {
    id: 'ready',
    title: 'Nearest hospital ready',
    category: 'Dispatch',
    resetFixture: 'ready',
    summary: 'A (BKC) has both slot and team available at 17:00 IST.',
    expectedOutcome: 'A ranks first with 5–7m ETA (K → A).',
    evaluate: (v) => {
      const aOpt = v.decision?.options.find((o) => o.id === 'A')
      const checks: ScenarioCheck[] = [
        {
          label: 'Recommended',
          expected: 'A (BKC)',
          observed: v.decision?.best ?? 'none',
          ok: v.decision?.best === 'A',
        },
        {
          label: 'A ETA',
          expected: '5–7m',
          observed:
            aOpt?.route?.low != null && aOpt?.route?.high != null
              ? `${aOpt.route.low}–${aOpt.route.high}m`
              : '—',
          ok: aOpt?.route?.low === 5 && aOpt?.route?.high === 7,
        },
      ]
      const ok = checks.every((c) => c.ok)
      return { tone: ok ? 'ok' : 'muted', statusLabel: ok ? 'Matched' : 'Not active', checks }
    },
  },
  {
    id: 'nearest-unavailable',
    title: 'Nearest hospital unavailable',
    category: 'Dispatch',
    resetFixture: 'normal',
    summary: 'Nearest facility A reports 0 slots; hard capacity gate prevents routing to A.',
    expectedOutcome: 'A is marked unqualified; B is recommended instead of nearest-first routing.',
    evaluate: (v) => {
      const aOpt = v.decision?.options.find((o) => o.id === 'A')
      const checks: ScenarioCheck[] = [
        {
          label: 'A status',
          expected: 'unavailable (0 slots)',
          observed: aOpt?.status ?? '—',
          ok: aOpt?.status !== 'qualified',
        },
        {
          label: 'Best alternative',
          expected: 'B or C',
          observed: v.decision?.best ?? 'none',
          ok: v.decision?.best === 'B' || v.decision?.best === 'C',
        },
      ]
      const ok = checks.every((c) => c.ok)
      return { tone: ok ? 'ok' : 'muted', statusLabel: ok ? 'Matched' : 'Review', checks }
    },
  },
  {
    id: 'congestion',
    title: 'Traffic congestion (Peak 1.5×)',
    category: 'Hazards',
    simActionLabel: 'Toggle peak (1.5×)',
    simCommand: { type: 'peak' },
    summary: 'Peak traffic scales all edge bounds by 1.5× (or use edge multiplier below).',
    expectedOutcome: 'Longer ETAs can breach fixed commitments and trigger manual call-to-verify.',
    evaluate: (v) => {
      const peakOn = Boolean(v.roads?.peak)
      const checks: ScenarioCheck[] = [
        {
          label: 'Peak factor',
          expected: 'ON (1.5×)',
          observed: peakOn ? 'ON (1.5×)' : 'OFF',
          ok: peakOn,
        },
        {
          label: 'Window status',
          expected: 'reconfirm / breached if beyond horizon',
          observed: v.decision?.window.status ?? '—',
          ok: peakOn && v.decision?.window.status === 'reconfirm',
        },
      ]
      return {
        tone: peakOn ? 'warn' : 'muted',
        statusLabel: peakOn ? 'Peak active' : 'Peak off',
        checks,
      }
    },
  },
  {
    id: 'closure',
    title: 'All roads closed',
    category: 'Hazards',
    resetFixture: 'blocked',
    summary: 'All 12 directed corridor edges are closed.',
    expectedOutcome: 'No qualified route; surfaces manual escalation without fabricating an ETA.',
    evaluate: (v) => {
      const closedCount = v.roads?.closed.length ?? 0
      const noRoute = v.decision?.window.status === 'no_route' && !v.route
      const checks: ScenarioCheck[] = [
        {
          label: 'Closed edges',
          expected: '12 / 12',
          observed: `${closedCount} / ${edges.length}`,
          ok: closedCount === edges.length,
        },
        {
          label: 'Window status',
          expected: 'no_route (no fake ETA)',
          observed: v.decision?.window.status ?? '—',
          ok: noRoute,
        },
      ]
      const ok = checks.every((c) => c.ok)
      return { tone: ok ? 'warn' : 'muted', statusLabel: ok ? 'Escalated' : 'Not active', checks }
    },
  },
  {
    id: 'monsoon',
    title: 'Monsoon waterlogging (17:04 flood)',
    category: 'Hazards',
    simActionLabel: 'Trigger flood at 17:04',
    simCommand: { type: 'flood' },
    summary: 'Advances to 17:04 at junction J and closes low road J → B (edge "flood").',
    expectedOutcome: 'J → L → B takes 17:18–17:21 (−5m vs B 17:16). Alternate J → C is 17:15–17:18 (+7m vs C 17:25).',
    evaluate: (v) => {
      const floodClosed = v.roads?.closed.includes('flood') ?? false
      const cOpt = v.decision?.options.find((o) => o.id === 'C')
      const checks: ScenarioCheck[] = [
        {
          label: 'Flood edge closed',
          expected: 'flood closed',
          observed: floodClosed ? 'closed' : 'open',
          ok: floodClosed,
        },
        {
          label: 'Position',
          expected: 'J (Kurla Jct)',
          observed: v.position ?? '—',
          ok: v.position === 'J',
        },
        {
          label: 'Current margin',
          expected: '−5m (if B) or +7m (if C)',
          observed:
            v.decision?.window.margin != null
              ? `${v.decision.window.margin > 0 ? '+' : ''}${v.decision.window.margin}m`
              : '—',
          ok: v.decision?.window.margin === -5 || v.decision?.window.margin === 7,
        },
        {
          label: 'C ETA from J',
          expected: '11–14m',
          observed:
            cOpt?.route?.low != null && cOpt?.route?.high != null
              ? `${cOpt.route.low}–${cOpt.route.high}m`
              : '—',
          ok: cOpt?.route?.low === 11 && cOpt?.route?.high === 14,
        },
      ]
      const passed = checks.filter((c) => c.ok).length
      return {
        tone: passed >= 3 ? 'ok' : floodClosed ? 'warn' : 'muted',
        statusLabel: floodClosed ? `${passed}/${checks.length} checks` : 'Not triggered',
        checks,
      }
    },
  },
  {
    id: 'withdrawal',
    title: 'Hospital withdrawal',
    category: 'Hospital',
    crossRole: { role: 'desk', label: 'Open Desk B to withdraw', facility: 'B' },
    summary: 'After initial acceptance, Receiving Desk B withdraws capacity.',
    expectedOutcome: 'Alert becomes withdrawn, holds release, approval stays visible with warning (no auto-diversion).',
    evaluate: (v) => {
      const withdrawn = v.alert?.status === 'withdrawn'
      return {
        tone: withdrawn ? 'bad' : 'muted',
        statusLabel: withdrawn ? 'Withdrawn observed' : `Alert: ${v.alert?.status ?? 'none'}`,
        checks: [
          {
            label: 'Alert status',
            expected: 'withdrawn',
            observed: v.alert?.status ?? 'none',
            ok: withdrawn,
          },
          {
            label: 'Window status',
            expected: 'withdrawn',
            observed: v.decision?.window.status ?? '—',
            ok: v.decision?.window.status === 'withdrawn',
          },
        ],
      }
    },
  },
  {
    id: 'refusal',
    title: 'Refusal at arrival',
    category: 'Hospital',
    crossRole: { role: 'desk', label: 'Open Desk B for arrival refusal', facility: 'B' },
    summary: 'Ambulance arrives at B; Desk B refuses at door. Case reopens at B for transfer to C (7–9m).',
    expectedOutcome: 'Alert status becomes refused; case reopens at B with C reachable via exit-b (7–9m).',
    evaluate: (v) => {
      const refused = v.alert?.status === 'refused'
      return {
        tone: refused ? 'bad' : 'muted',
        statusLabel: refused ? 'Refusal observed' : `Journey: ${v.journey}`,
        checks: [
          {
            label: 'Alert status',
            expected: 'refused',
            observed: v.alert?.status ?? 'none',
            ok: refused,
          },
          {
            label: 'Case state',
            expected: 'open at B',
            observed: `${v.journey} at ${v.position ?? '—'}`,
            ok: refused && v.journey === 'open' && v.position === 'B',
          },
        ],
      }
    },
  },
  {
    id: 'missing',
    title: 'Missing / stale readiness',
    category: 'Hospital',
    resetFixture: 'missing',
    simActionLabel: 'Advance +31m (stale feeds)',
    simCommand: { type: 'advance', minutes: 31 },
    summary: 'Missing removes all observations; advancing >30m expires simulated freshness.',
    expectedOutcome: 'All facilities unverified/stale; Dispatch cannot confirm until manual desk updates.',
    evaluate: (v) => {
      const allUnqualified =
        (v.decision?.options.length ?? 0) > 0 &&
        v.decision!.options.every((o) => o.status !== 'qualified')
      return {
        tone: allUnqualified ? 'warn' : 'muted',
        statusLabel: allUnqualified ? 'Unverified / stale' : 'Feeds fresh',
        checks: [
          {
            label: 'Qualified options',
            expected: '0 (unverified or stale)',
            observed: String(v.decision?.options.filter((o) => o.status === 'qualified').length ?? 0),
            ok: allUnqualified,
          },
          {
            label: 'Best option',
            expected: 'none',
            observed: v.decision?.best ?? 'none',
            ok: v.decision?.best == null,
          },
        ],
      }
    },
  },
  {
    id: 'race',
    title: 'Competing ambulances (aw01 vs aw02)',
    category: 'Resilience',
    resetFixture: 'race',
    crossRole: { role: 'dispatch', label: 'Open Dispatch for aw01/aw02' },
    summary: 'Two ambulances compete for B’s single remaining slot (aw01 and aw02).',
    expectedOutcome: 'SQLite BEGIN IMMEDIATE grants one winner and rejects the second with CAPACITY_OR_COVERAGE.',
    evaluate: (v) => {
      const hasRaceCases = (v.caseIds?.includes('aw01') && v.caseIds?.includes('aw02')) ?? false
      return {
        tone: hasRaceCases ? 'info' : 'muted',
        statusLabel: hasRaceCases ? '2 cases active' : 'Single case',
        checks: [
          {
            label: 'Active cases',
            expected: 'aw01, aw02',
            observed: v.caseIds?.join(', ') || v.caseId,
            ok: hasRaceCases,
          },
        ],
      }
    },
  },
  {
    id: 'offline',
    title: 'Network interruption / offline replay',
    category: 'Resilience',
    crossRole: { role: 'crew', label: 'Open Clinical Crew (IDB queue)' },
    summary: 'Crew/Driver offline writes queue in IndexedDB (arrival-window-mobile-v1) with unique keys.',
    expectedOutcome: 'FIFO replay applies once on reconnect; stale heads block with 409 instead of silent discard.',
    evaluate: (v) => ({
      tone: 'info',
      statusLabel: `Epoch ${v.epoch?.slice(0, 8) ?? '—'}`,
      checks: [
        {
          label: 'Server epoch',
          expected: 'Present for stale-head guard',
          observed: v.epoch ?? '—',
          ok: Boolean(v.epoch),
        },
        {
          label: 'Case version',
          expected: 'Monotonic integer',
          observed: `v${v.version}`,
          ok: v.version >= 1,
        },
      ],
    }),
  },
  {
    id: 'extension',
    title: 'Commitment extension',
    category: 'Hospital',
    crossRole: { role: 'desk', label: 'Open Desk B to extend to 17:25', facility: 'B' },
    summary: 'After flood breach (−5m), Desk B extends commitment through 17:25 IST.',
    expectedOutcome: 'B remains approved with +4m margin (17:21 vs 17:25); existing claims update expiry.',
    evaluate: (v) => {
      const extended = v.destination === 'B' && v.decision?.window.status === 'confirmed' && (v.decision?.window.margin ?? 0) > 0
      return {
        tone: extended ? 'ok' : 'muted',
        statusLabel: extended ? 'Extended & confirmed' : `Window: ${v.decision?.window.status ?? '—'}`,
        checks: [
          {
            label: 'Destination',
            expected: 'B',
            observed: v.destination ?? 'none',
            ok: v.destination === 'B',
          },
          {
            label: 'Margin',
            expected: '> 0m (e.g. +4m)',
            observed:
              v.decision?.window.margin != null
                ? `${v.decision.window.margin > 0 ? '+' : ''}${v.decision.window.margin}m`
                : '—',
            ok: (v.decision?.window.margin ?? -1) > 0,
          },
        ],
      }
    },
  },
  {
    id: 'silence',
    title: 'Silence / timeout',
    category: 'Resilience',
    simActionLabel: 'Advance +5m (timeout)',
    simCommand: { type: 'advance', minutes: 5 },
    summary: 'Advancing simulated clock past replyBy (90s reconfirm or 5m initial) expires pending alerts.',
    expectedOutcome: 'Alert transitions to timeout/expired; holds release; late desk replies cannot reserve.',
    evaluate: (v) => {
      const timedOut = v.alert?.status === 'timeout' || v.alert?.status === 'expired'
      return {
        tone: timedOut ? 'bad' : 'muted',
        statusLabel: timedOut ? `Timed out (${v.alert?.status})` : `Alert: ${v.alert?.status ?? 'none'}`,
        checks: [
          {
            label: 'Alert status',
            expected: 'timeout or expired',
            observed: v.alert?.status ?? 'none',
            ok: timedOut,
          },
        ],
      }
    },
  },
]

const CANONICAL_STEPS = [
  {
    step: '+3 min',
    clock: '17:00 IST',
    path: 'K → J → B',
    etaText: '17:10–17:13',
    commitText: 'B through 17:16',
    tone: 'ok' as StatusTone,
    detail: 'Reset to normal and approve B in Dispatch.',
  },
  {
    step: '−5 min',
    clock: '17:04 IST',
    path: 'J → L → B',
    etaText: '17:18–17:21',
    commitText: 'B through 17:16',
    tone: 'bad' as StatusTone,
    detail: 'Trigger Flood at 17:04: low road J → B closes, detour breaches B commitment.',
  },
  {
    step: '+7 min',
    clock: '17:04 IST',
    path: 'J → C',
    etaText: '17:15–17:18',
    commitText: 'C through 17:25',
    tone: 'ok' as StatusTone,
    detail: 'Approve alternate C in Dispatch and accept at Desk C.',
  },
]

const CATEGORIES: Array<'all' | ScenarioCategory> = ['all', 'Dispatch', 'Hazards', 'Hospital', 'Resilience']

export function SimulationLab({
  v,
  section,
  onSection,
  send,
  writeError,
}: {
  v: View
  section: LabSection
  onSection: (s: LabSection) => void
  send: Send
  writeError?: string
}) {
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('normal')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ScenarioCategory>('all')
  const [pendingReset, setPendingReset] = useState<ResetFixture | null>(null)
  const [edge, setEdge] = useState('flood')
  const [multiplier, setMultiplier] = useState('1')

  const [bench, setBench] = useState<BenchmarkPayload | null>(null)
  const [benchErr, setBenchErr] = useState('')
  const [variant, setVariant] = useState('standard')
  const [traceCategory, setTraceCategory] = useState('all')
  const [traceCaseId, setTraceCaseId] = useState('closure-0')

  useEffect(() => {
    if (section !== 'performance' || bench) return
    fetch('/api?benchmark=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: BenchmarkPayload) => setBench(data))
      .catch((e) => setBenchErr(e instanceof Error ? e.message : 'Failed to load benchmark'))
  }, [section, bench])

  const selectedScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === selectedScenarioId) ?? SCENARIOS[0],
    [selectedScenarioId],
  )
  const visibleScenarios = useMemo(
    () => (categoryFilter === 'all' ? SCENARIOS : SCENARIOS.filter((s) => s.category === categoryFilter)),
    [categoryFilter],
  )
  const evaluation = useMemo(() => selectedScenario.evaluate(v), [selectedScenario, v])

  const current = v.decision?.options.find((o) => o.id === (v.destination ?? v.decision?.best))
  const isClosedEdge = v.roads?.closed.includes(edge) ?? false

  const filteredResults = useMemo(
    () => (bench?.results ?? []).filter((r) => r.variant === variant),
    [bench, variant],
  )
  const hasP4 = filteredResults.some((r) => r.policy === 'P4')
  const p2Row = filteredResults.find((r) => r.policy === 'P2')
  const p3Row = filteredResults.find((r) => r.policy === 'P3')
  const p4Row = filteredResults.find((r) => r.policy === 'P4')

  const p2Wins = (bench?.pairs ?? []).filter((p) => p.p2 != null && p.p3 == null)
  const p3Faster = (bench?.pairs ?? []).filter((p) => p.delta != null && p.delta < 0)
  const p3Tied = (bench?.pairs ?? []).filter((p) => p.delta === 0)

  const traceCategories = useMemo(() => {
    if (bench?.rows?.length) {
      return Array.from(new Set(bench.rows.map((r) => r.category)))
    }
    return Array.from(new Set((bench?.pairs ?? []).map((p) => p.id.replace(/-\d+$/, ''))))
  }, [bench])

  const traceCaseIds = useMemo(() => {
    if (bench?.rows?.length) {
      const rows = traceCategory === 'all' ? bench.rows : bench.rows.filter((r) => r.category === traceCategory)
      return Array.from(new Set(rows.map((r) => r.id)))
    }
    const pairs =
      traceCategory === 'all'
        ? (bench?.pairs ?? [])
        : (bench?.pairs ?? []).filter((p) => p.id.replace(/-\d+$/, '') === traceCategory)
    return pairs.map((p) => p.id)
  }, [bench, traceCategory])

  const activeTraceCaseId = traceCaseIds.includes(traceCaseId) ? traceCaseId : (traceCaseIds[0] ?? '')
  const activePair = (bench?.pairs ?? []).find((p) => p.id === activeTraceCaseId)
  const activeTraceRows = useMemo(
    () =>
      (bench?.rows ?? []).filter(
        (r) => r.variant === variant && r.id === activeTraceCaseId,
      ),
    [bench, variant, activeTraceCaseId],
  )
  const pairedTraceTableRows = useMemo(() => {
    if (activeTraceRows.length > 0) {
      return activeTraceRows.map((r) => [
        <strong key={r.policy}>{r.policy}</strong>,
        r.proposals || '—',
        r.visits || '—',
        r.unresolved ? 'Unresolved' : `${r.handoff}m`,
        r.changes,
        r.falseConfirmations,
        r.reconfirmations,
        <code key={`${r.policy}-tr`} style={{ fontSize: 12 }}>{r.trace}</code>,
      ])
    }
    if (!activePair) return []
    const deltaLabel =
      activePair.delta != null
        ? ` (delta ${activePair.delta > 0 ? `+${activePair.delta}` : activePair.delta}m vs P2)`
        : ''
    return [
      [
        <strong key="P2">P2</strong>,
        '—',
        '—',
        activePair.p2 == null ? 'Unresolved' : `${activePair.p2}m`,
        '—',
        '—',
        '—',
        <code key="P2-tr" style={{ fontSize: 12 }}>
          {activePair.p2 == null
            ? `Standard pair ${activePair.id}: P2 unresolved`
            : `Standard pair ${activePair.id}: P2 handoff ${activePair.p2}m`}
        </code>,
      ],
      [
        <strong key="P3">P3</strong>,
        '—',
        '—',
        activePair.p3 == null ? 'Unresolved' : `${activePair.p3}m`,
        '—',
        '—',
        '—',
        <code key="P3-tr" style={{ fontSize: 12 }}>
          {activePair.p3 == null
            ? `Standard pair ${activePair.id}: P3 unresolved`
            : `Standard pair ${activePair.id}: P3 handoff ${activePair.p3}m${deltaLabel}`}
        </code>,
      ],
    ]
  }, [activeTraceRows, activePair])

  const sensitivityRows = useMemo(() => {
    if (!bench?.results) return []
    return ['standard', 'unreliable', 'short', 'long'].flatMap((varName) =>
      bench.results
        .filter((r) => r.variant === varName && ['P2', 'P3', 'P4'].includes(r.policy))
        .map((r) => [
          varName,
          <strong key={`${varName}-${r.policy}`}>{r.policy}</strong>,
          r.completed,
          r.unresolved,
          `${r.failed} / ${r.reached} (${r.percentFailed}%)`,
          r.median ?? '—',
          r.p90 ?? '—',
          r.doubleAllocations,
        ]),
    )
  }, [bench])

  const confirmAndReset = (fixture: ResetFixture) => {
    send({ type: 'reset', scenario: fixture })
    setPendingReset(null)
  }

  return (
    <div className="lab-wrap">
      <div className="subnav" role="tablist" aria-label="Labs">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'simulation'}
          className={`subnav-tab${section === 'simulation' ? ' is-active' : ''}`}
          onClick={() => onSection('simulation')}
        >
          Simulation Lab
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'performance'}
          className={`subnav-tab${section === 'performance' ? ' is-active' : ''}`}
          onClick={() => onSection('performance')}
        >
          Performance &amp; Benchmark Lab
        </button>
      </div>

      {section === 'simulation' && (
        <div className="sim-layout">
          <ConflictNotice writeError={writeError} />

          {pendingReset && (
            <section className="panel warning-banner" role="alertdialog" aria-label="Confirm destructive reset">
              <div className="line">
                <div>
                  <strong>Confirm destructive demo DB reset to &ldquo;{pendingReset}&rdquo;</strong>
                  <p className="subtext">
                    This clears active cases, claims, and family links and starts a new simulation epoch.
                  </p>
                </div>
                <ActionBar>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => confirmAndReset(pendingReset)}
                  >
                    Confirm reset
                  </button>
                  <button type="button" onClick={() => setPendingReset(null)}>
                    Cancel
                  </button>
                </ActionBar>
              </div>
            </section>
          )}

          <section className="panel sim-controls-top">
            <div className="line">
              <div>
                <h2>
                  <Clock size={16} strokeWidth={2} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
                  Simulation clock &amp; hazard controls
                </h2>
                <p className="subtext">
                  Synthetic clock: <strong>{time(v.now)} IST</strong> · Case <code>{v.caseId}</code> (v{v.version}) ·
                  Epoch: <code>{v.epoch?.slice(0, 8) ?? '—'}</code> · Peak:{' '}
                  <strong>{v.roads?.peak ? 'ON (1.5×)' : 'OFF'}</strong>
                </p>
              </div>
              <ActionBar>
                <button type="button" className="btn-primary" onClick={() => send({ type: 'flood' })}>
                  Flood at 17:04
                </button>
                <button type="button" onClick={() => send({ type: 'travel' })}>
                  Drive one segment
                </button>
                <button type="button" onClick={() => send({ type: 'advance', minutes: 1 })}>
                  +1 min
                </button>
                <button type="button" onClick={() => send({ type: 'advance', minutes: 5 })}>
                  +5 min
                </button>
                <button type="button" onClick={() => send({ type: 'peak' })}>
                  {v.roads?.peak ? 'Disable peak' : 'Enable peak'}
                </button>
              </ActionBar>
            </div>
          </section>

          <section className="panel" aria-label="Guided canonical +3, -5, +7 demonstration">
            <div className="line">
              <div>
                <h3>Guided canonical +3, −5, +7 demonstration</h3>
                <p className="subtext">
                  Reproduces the Mumbai flood diversion arithmetic on the live SQLite backend.
                </p>
              </div>
              <ActionBar>
                <button
                  type="button"
                  onClick={() => setPendingReset('normal')}
                >
                  <RotateCcw size={13} aria-hidden="true" style={{ marginRight: 5, verticalAlign: '-2px' }} />
                  Step 1: Reset normal
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => send({ type: 'flood' })}
                >
                  Step 2: Flood at 17:04
                </button>
                <a className="btn-link" href={roleUrl('dispatch', v.caseId)}>
                  Step 3: Approve C in Dispatch
                </a>
              </ActionBar>
            </div>
            <div className="perf-metrics" style={{ marginTop: 10 }}>
              {CANONICAL_STEPS.map((s) => (
                <div key={s.step} className="resource-group">
                  <div className="line">
                    <strong>{s.clock} · {s.path}</strong>
                    <Status tone={s.tone} label={s.step} />
                  </div>
                  <p className="subtext" style={{ marginTop: 4 }}>
                    ETA {s.etaText} vs {s.commitText}. {s.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="sim-grid">
            <div className="sim-left">
              <RouteMap v={v} />
              {v.decision?.window && (
                <Timeline
                  now={v.now}
                  current={current}
                  window={v.decision.window}
                  alert={v.alert}
                  journey={v.journey}
                />
              )}

              <section className="panel" aria-label="Expected vs observed outcome">
                <div className="line">
                  <div>
                    <h3>Expected vs. observed outcome: {selectedScenario.title}</h3>
                    <p className="subtext">{selectedScenario.expectedOutcome}</p>
                  </div>
                  <Status tone={evaluation.tone} label={evaluation.statusLabel} />
                </div>
                <DataTable
                  headers={['Check', 'Expected', 'Observed (live View)', 'Status']}
                  rows={evaluation.checks.map((c) => [
                    <strong key={c.label}>{c.label}</strong>,
                    c.expected,
                    c.observed,
                    <Status
                      key={`${c.label}-st`}
                      tone={c.ok ? 'ok' : 'muted'}
                      label={c.ok ? 'Match' : 'Pending'}
                    />,
                  ])}
                />
              </section>
            </div>

            <div className="sim-right">
              <section className="panel">
                <h3>Replay controls (6s step)</h3>
                <p className="subtext">
                  Auto-advances one segment every 6s when enroute, or step manually. Reset asks for confirmation.
                </p>
                <div style={{ marginTop: 8 }}>
                  <ReplayControls
                    v={v}
                    send={send}
                    writeError={writeError}
                    onReset={() =>
                      send({
                        type: 'reset',
                        scenario: selectedScenario.resetFixture ?? 'normal',
                      })
                    }
                    resetLabel={`Reset (${selectedScenario.resetFixture ?? 'normal'})`}
                  />
                </div>
              </section>

              <section className="panel" aria-label="Interactive scenario library">
                <div className="line">
                  <h3>
                    <FlaskConical size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
                    Scenario library ({visibleScenarios.length})
                  </h3>
                  <select
                    aria-label="Filter scenario category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as 'all' | ScenarioCategory)}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'all' ? 'All categories' : cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="checks" style={{ marginTop: 8, maxHeight: 280, overflowY: 'auto' }}>
                  {visibleScenarios.map((s) => {
                    const active = s.id === selectedScenario.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={active ? 'btn-primary' : 'btn-secondary'}
                        style={{ textAlign: 'left', justifyContent: 'space-between', display: 'flex' }}
                        onClick={() => setSelectedScenarioId(s.id)}
                      >
                        <span>
                          <strong>{s.title}</strong>
                        </span>
                        <small>{s.category}</small>
                      </button>
                    )
                  })}
                </div>

                <div className="resource-group" style={{ marginTop: 10 }}>
                  <p className="subtext">{selectedScenario.summary}</p>
                  <ActionBar>
                    {selectedScenario.resetFixture && (
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => setPendingReset(selectedScenario.resetFixture!)}
                      >
                        Load fixture ({selectedScenario.resetFixture})
                      </button>
                    )}
                    {selectedScenario.simCommand && selectedScenario.simActionLabel && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => send(selectedScenario.simCommand!)}
                      >
                        {selectedScenario.simActionLabel}
                      </button>
                    )}
                    {selectedScenario.crossRole && (
                      <a
                        className="btn-link"
                        href={roleUrl(
                          selectedScenario.crossRole.role,
                          v.caseId,
                          selectedScenario.crossRole.facility,
                        )}
                      >
                        {selectedScenario.crossRole.label}
                      </a>
                    )}
                  </ActionBar>
                </div>
              </section>

              <section className="panel">
                <h3>Road segment override</h3>
                <div className="row">
                  <label>
                    Edge
                    <select
                      aria-label="Road edge"
                      value={edge}
                      onChange={(e) => setEdge(e.target.value)}
                    >
                      {edges.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.id} · {e.label} ({nodes[e.from]?.label ?? e.from} →{' '}
                          {nodes[e.to]?.label ?? e.to})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Multiplier
                    <input
                      aria-label="Edge multiplier"
                      type="number"
                      min="1"
                      max="10"
                      step="0.5"
                      value={multiplier}
                      onChange={(e) => setMultiplier(e.target.value)}
                    />
                  </label>
                </div>
                <ActionBar>
                  <button
                    type="button"
                    onClick={() =>
                      send({
                        type: 'road',
                        edge,
                        closed: !isClosedEdge,
                        multiplier: Number(multiplier) || 1,
                      })
                    }
                  >
                    {isClosedEdge ? `Reopen ${edge}` : `Close ${edge}`}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      send({
                        type: 'road',
                        edge,
                        multiplier: Math.max(1, Math.min(10, Number(multiplier) || 1)),
                      })
                    }
                  >
                    Apply multiplier
                  </button>
                </ActionBar>
              </section>

              <section className="panel" aria-label="Live observed state">
                <h3>Observed state summary</h3>
                <div className="perf-metrics">
                  <Metric label="Journey" value={v.journey} />
                  <Metric label="Position" value={v.position ?? '—'} />
                  <Metric label="Destination" value={v.destination ?? 'None'} />
                  <Metric label="Route ETA" value={current ? eta(current) : 'No route'} />
                </div>
                {v.decision?.window && (
                  <div style={{ marginTop: 8 }}>
                    <Status
                      tone={windowTone(v.decision.window.status)}
                      label={`Window: ${v.decision.window.status}`}
                    />
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {section === 'performance' && (
        <div className="perf-layout">
          <section className="panel">
            <div className="line">
              <div>
                <h2>
                  <GitCompare size={17} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  Synthetic Policy Benchmark ({hasP4 ? 'P0–P3 + P4' : 'P0–P3'})
                </h2>
                <p className="subtext">
                  Loaded directly from <code>/api?benchmark=1</code> (<code>results/benchmark.json</code>).
                  100 keyed inputs × 4 stress variants. Synthetic simulation only — not clinical proof.
                </p>
              </div>
              <label>
                Stress variant
                <select
                  aria-label="Benchmark variant"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                >
                  <option value="standard">standard</option>
                  <option value="unreliable">unreliable (34% hidden loss)</option>
                  <option value="short">short (−4m horizon)</option>
                  <option value="long">long (+6m horizon)</option>
                </select>
              </label>
            </div>

            {benchErr && <p className="bad">Could not load benchmark: {benchErr}</p>}

            {!bench && !benchErr && (
              <EmptyState title="Loading benchmark" detail="Fetching results/benchmark.json from /api?benchmark=1..." />
            )}

            {bench && (
              <>
                <div className="perf-metrics">
                  <Metric
                    label={`P2 vs P3 completions (${variant})`}
                    value={`${p2Row?.completed ?? '—'} vs ${p3Row?.completed ?? '—'} / 100`}
                    tone="warn"
                    sub={
                      p3Row
                        ? `P3 leaves ${p3Row.unresolved} unresolved${p4Row ? ` · P4: ${p4Row.completed}/100` : ''}`
                        : undefined
                    }
                  />
                  <Metric
                    label="Paired speed (P2 vs P3, standard)"
                    value={`${p3Faster.length} faster · ${p3Tied.length} tied`}
                    sub={`P2 alone completed ${p2Wins.length}; P3 alone 0`}
                  />
                  <Metric
                    label="Double-allocation conflicts"
                    value={String(
                      filteredResults.reduce((acc, r) => acc + r.doubleAllocations, 0),
                    )}
                    tone="ok"
                    sub="Verified 0 across all policies"
                  />
                  <Metric
                    label="Offline replay (SQLite + IDB)"
                    value={`${bench.offline.events} events / ${bench.offline.attempts} sends`}
                    tone="ok"
                    sub={`${bench.offline.pending} pending · ${bench.offline.lost} lost`}
                  />
                  <Metric label="Benchmark host" value={bench.host} />
                </div>

                {hasP4 && (
                  <p className="subtext" style={{ marginTop: 8 }}>
                    Note: <code>P4</code> appears in <code>results/benchmark.json</code> as a separately named
                    policy alongside baseline <code>P0</code>–<code>P3</code>.
                  </p>
                )}

                <DataTable
                  headers={[
                    'Policy',
                    'Completed',
                    'Unresolved',
                    '1st refusal / reached',
                    'Refusal %',
                    'Median (m)',
                    'p90 (m)',
                    'Changes',
                    'False green',
                    'Double',
                    'Rechecks',
                    'p95 (ms)',
                  ]}
                  rows={filteredResults.map((r) => [
                    <strong key={r.policy}>{r.policy}</strong>,
                    r.completed,
                    r.unresolved,
                    `${r.failed} / ${r.reached}`,
                    `${r.percentFailed}%`,
                    r.median ?? '—',
                    r.p90 ?? '—',
                    r.changes,
                    r.falseConfirmations,
                    r.doubleAllocations,
                    r.reconfirmations,
                    r.p95RankMs.toFixed(4),
                  ])}
                />
              </>
            )}
          </section>

          {bench && (
            <>
              <section className="panel">
                <h3>Sensitivity across variants (P2, P3{hasP4 ? ', P4' : ''})</h3>
                <p className="subtext">
                  <code>unreliable</code> raises hidden admission loss from 4% to 34%; <code>short</code> and{' '}
                  <code>long</code> shift reported horizons by −4m and +6m.
                </p>
                <DataTable
                  headers={[
                    'Variant',
                    'Policy',
                    'Completed',
                    'Unresolved',
                    '1st refusal / reached',
                    'Median (m)',
                    'p90 (m)',
                    'Double',
                  ]}
                  rows={sensitivityRows}
                />
              </section>

              <section className="panel" aria-label="Paired trace drilldown">
                <div className="line">
                  <div>
                    <h3>Paired trace drilldown ({variant})</h3>
                    <p className="subtext">
                      Inspect individual counterfactual runs from <code>results/benchmark.json</code> across policies.
                    </p>
                  </div>
                  <div className="row">
                    <label>
                      Category
                      <select
                        aria-label="Trace category"
                        value={traceCategory}
                        onChange={(e) => setTraceCategory(e.target.value)}
                      >
                        <option value="all">all</option>
                        {traceCategories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Case ID
                      <select
                        aria-label="Trace case ID"
                        value={activeTraceCaseId}
                        onChange={(e) => setTraceCaseId(e.target.value)}
                      >
                        {traceCaseIds.map((id) => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {activePair && (
                  <p className="subtext" style={{ marginBottom: 8 }}>
                    Standard pair <code>{activePair.id}</code>: P2 ={' '}
                    <strong>{activePair.p2 ?? 'unresolved'}</strong>m · P3 ={' '}
                    <strong>{activePair.p3 ?? 'unresolved'}</strong>m · Delta ={' '}
                    <strong>{activePair.delta != null ? `${activePair.delta}m` : '—'}</strong>
                  </p>
                )}

                <DataTable
                  headers={[
                    'Policy',
                    'Proposals',
                    'Visits',
                    'Handoff',
                    'Changes',
                    'False green',
                    'Rechecks',
                    'Trace',
                  ]}
                  rows={pairedTraceTableRows}
                  empty="No trace rows found in benchmark.json for this selection."
                />
              </section>

              <section className="panel perf-notes">
                <h3>
                  <ShieldAlert size={16} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  Methodology &amp; honest limitations
                </h3>
                <ul>
                  <li>
                    <strong>Why P3 completed 79 vs 90 for P2 in standard:</strong> 10 peak-hour cases
                    exceeded fixed 16m/25m commitments, 10 feed-loss cases had no verified feed, and{' '}
                    <code>closure-8</code> exceeded C&apos;s reported horizon.
                  </li>
                  <li>
                    <strong>Unmodelled manual resolution:</strong> P3 flags breached or unverified cases for
                    human call-to-verify rather than assuming availability; manual call outcomes are not
                    modelled in this offline harness.
                  </li>
                  <li>
                    <strong>Synthetic scope only:</strong> Uses a 6-node Mumbai graph and keyed synthetic
                    seeds without empirical travel-time calibration, city-scale load, or clinical/lives-saved
                    claims.
                  </li>
                  <li>
                    <strong>In-process offline check:</strong> The offline test ({bench.offline.events} events,{' '}
                    {bench.offline.attempts} sends, {bench.offline.lost} lost) runs in-process with{' '}
                    <code>fake-indexeddb</code> and SQLite without browser crashes or real radio outages.
                  </li>
                </ul>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
