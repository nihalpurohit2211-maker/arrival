'use client'

import { useEffect, useRef, useState } from 'react'
import { MIN, START } from '../src/domain.ts'
import type { Alert, Decision, Incident, Option } from '../src/domain.ts'
import { WindowBar } from './WindowBar'

type BeatId = 'match' | 'accepted' | 'flood' | 'divert'

type HeroBeat = {
  id: BeatId
  step: string
  pill: string
  shortPill: string
  kicker: string
  summary: string
  storyJumpAt: number
  destination: string | null
  journey: Incident['journey']
  now: number
  earliest: number | null
  latest: number | null
  windowState: Decision['window']
  alert: Alert | null
  options?: Option[]
  ambX: number
  ambY: number
  showFlood: boolean
  activeTarget: 'B' | 'C'
  bLabel: string
  cLabel: string
  tone: 'neutral' | 'ok' | 'bad'
}

const MATCH_OPTIONS: Option[] = [
  {
    id: 'A',
    name: 'BKC General',
    status: 'unavailable',
    reasons: ['No slot available'],
    route: null,
    earliest: null,
    latest: null,
    handoff: null,
    through: null,
  },
  {
    id: 'B',
    name: 'Sion Trauma',
    status: 'qualified',
    reasons: ['Qualified'],
    route: null,
    earliest: START + 10 * MIN,
    latest: START + 13 * MIN,
    handoff: 2,
    through: START + 16 * MIN,
  },
  {
    id: 'C',
    name: 'Chembur Care',
    status: 'qualified',
    reasons: ['Backup option'],
    route: null,
    earliest: START + 14 * MIN,
    latest: START + 17 * MIN,
    handoff: 2,
    through: START + 25 * MIN,
  },
]

const HERO_BEATS: HeroBeat[] = [
  {
    id: 'match',
    step: '01',
    pill: '01 Match',
    shortPill: '01 Match',
    kicker: '01 · MATCH · 17:00',
    summary: 'Hard readiness gates exclude A · BKC (no slot). B · Sion leads at 10–13 min; C · Chembur backs up.',
    storyJumpAt: 0.12,
    destination: null,
    journey: 'open',
    now: START,
    earliest: null,
    latest: null,
    windowState: {
      status: 'unverified',
      coverage: 'UNCONFIRMED',
      sourceTier: 'feed',
      margin: null,
      deadline: null,
      responseDeadline: null,
      suggestedThrough: null,
      minExtensionMin: null,
      action: 'Select qualified hospital B · Sion',
    },
    alert: null,
    options: MATCH_OPTIONS,
    // Start well east of Kurla node (135) so sprite/shadow never overlap Kurla label
    ambX: 228,
    ambY: 248,
    showFlood: false,
    activeTarget: 'B',
    bLabel: 'B · Sion · 10–13m',
    cLabel: 'C · Chembur · 14–17m',
    tone: 'neutral',
  },
  {
    id: 'accepted',
    step: '02',
    pill: '02 Accepted +3m',
    shortPill: '02 Accepted +3m',
    kicker: '02 · ACCEPTED · 17:00',
    summary: 'B · Sion desk accepts through 17:16. Latest ETA 17:13 leaves a signed +3 min buffer.',
    storyJumpAt: 0.42,
    destination: 'B',
    journey: 'enroute',
    now: START,
    earliest: START + 10 * MIN,
    latest: START + 13 * MIN,
    windowState: {
      status: 'confirmed',
      coverage: 'COVERED',
      sourceTier: 'desk',
      margin: 3,
      deadline: START + 16 * MIN,
      responseDeadline: null,
      suggestedThrough: START + 16 * MIN,
      minExtensionMin: 0,
      action: 'Retain approved destination',
    },
    alert: {
      id: 'hero-ill-b-1',
      facility: 'B',
      status: 'accepted',
      sentAt: START,
      replyBy: START + 90_000,
      until: START + 16 * MIN,
    },
    ambX: 294,
    ambY: 248,
    showFlood: false,
    activeTarget: 'B',
    bLabel: 'B · Accepted · +3m',
    cLabel: 'C · Chembur · 14–17m',
    tone: 'ok',
  },
  {
    id: 'flood',
    step: '03',
    pill: '03 Flood −5m',
    shortPill: '03 Flood −5m',
    kicker: '03 · FLOOD BREACH · 17:04',
    summary: 'Waterlogging closes Kurla low road. Detour pushes latest ETA to 17:21 (−5 min breach) — never a silent reroute.',
    storyJumpAt: 0.66,
    destination: 'B',
    journey: 'enroute',
    now: START + 4 * MIN,
    earliest: START + 18 * MIN,
    latest: START + 21 * MIN,
    windowState: {
      status: 'reconfirm',
      coverage: 'BREACH',
      sourceTier: 'desk',
      margin: -5,
      deadline: START + 16 * MIN,
      responseDeadline: START + 5.5 * MIN,
      suggestedThrough: START + 23 * MIN,
      minExtensionMin: 5,
      action: 'B declines past 17:16 — review backup C',
    },
    alert: {
      id: 'hero-ill-b-2',
      facility: 'B',
      status: 'reconfirm',
      sentAt: START,
      replyBy: START + 5.5 * MIN,
      until: START + 16 * MIN,
    },
    ambX: 372,
    ambY: 248,
    showFlood: true,
    activeTarget: 'B',
    bLabel: 'B · reconfirm (−5m)',
    cLabel: 'C · Chembur · 14–17m',
    tone: 'bad',
  },
  {
    id: 'divert',
    step: '04',
    pill: '04 Divert C +7m',
    shortPill: '04 Divert +7m',
    kicker: '04 · DIVERTED TO C · 17:04',
    summary: 'B declines; operator approves backup C · Chembur through 17:25, restoring a +7 min covered window.',
    storyJumpAt: 0.92,
    destination: 'C',
    journey: 'enroute',
    now: START + 4 * MIN,
    earliest: START + 15 * MIN,
    latest: START + 18 * MIN,
    windowState: {
      status: 'confirmed',
      coverage: 'COVERED',
      sourceTier: 'desk',
      margin: 7,
      deadline: START + 25 * MIN,
      responseDeadline: null,
      suggestedThrough: START + 25 * MIN,
      minExtensionMin: 0,
      action: 'Retain approved destination',
    },
    alert: {
      id: 'hero-ill-c-1',
      facility: 'C',
      status: 'accepted',
      sentAt: START + 4 * MIN,
      replyBy: START + 6 * MIN,
      until: START + 25 * MIN,
    },
    ambX: 536,
    ambY: 300,
    showFlood: true,
    activeTarget: 'C',
    bLabel: 'B · declined',
    cLabel: 'C · Approved · +7m',
    tone: 'ok',
  },
]

type Chapter = {
  id: 'match' | 'commit' | 'adapt' | 'arrive'
  range: [number, number]
  jumpAt: number
  kicker: string
  title: string
  body: string
}

const CHAPTERS: Chapter[] = [
  {
    id: 'match',
    range: [0, 0.28],
    jumpAt: 0.08,
    kicker: '01 · MATCH',
    title: 'Nearest A has no slot; B qualifies at 10–13 min',
    body: 'Hard capability and freshness gates exclude A · BKC (0 slots) immediately. B · Sion (10–13 min) and backup C · Chembur (14–17 min) qualify from Kurla.',
  },
  {
    id: 'commit',
    range: [0.28, 0.54],
    jumpAt: 0.4,
    kicker: '02 · COMMIT',
    title: 'B · Sion accepts through 17:16 (+3 min covered)',
    body: 'Every role sees the same signed commitment deadline and evidence tier — never an unverified bed feed masquerading as acceptance.',
  },
  {
    id: 'adapt',
    range: [0.54, 0.8],
    jumpAt: 0.66,
    kicker: '03 · FLOOD & BREACH',
    title: 'Waterlogging at 17:04 triggers a −5 min breach',
    body: 'Flooding closes the Kurla low road; detouring pushes latest ETA to 17:21 (−5 min BREACH). B declines past 17:16 and dispatch reviews backup C.',
  },
  {
    id: 'arrive',
    range: [0.8, 1.01],
    jumpAt: 0.92,
    kicker: '04 · ARRIVE',
    title: 'Human-approved diversion restores +7 min margin',
    body: 'The driver keeps an approved corridor to C · Chembur, the receiving desk prepares the right team, the crew records handoff, and the family sees minimal progress.',
  },
]

// Hero corridor card viewBox (960x440) — generous margins around labels & ambulance
const HERO_NODES = {
  K: { x: 135, y: 248, label: 'Kurla' },
  J: { x: 372, y: 248, label: 'Kurla Jct' },
  A: { x: 432, y: 102, label: 'A · BKC' },
  L: { x: 610, y: 92, label: 'LBS Marg' },
  B: { x: 818, y: 196, label: 'B · Sion' },
  C: { x: 668, y: 342, label: 'C · Chembur' },
} as const

// Scroll story corridor layout (1200x680)
const MAP_NODES = {
  K: { x: 195, y: 360, label: 'Kurla' },
  J: { x: 470, y: 360, label: 'Kurla Jct' },
  A: { x: 545, y: 170, label: 'A · BKC', sub: 'no slot' },
  L: { x: 755, y: 155, label: 'LBS Marg' },
  B: { x: 1010, y: 295, label: 'B · Sion', sub: '10–13m' },
  C: { x: 830, y: 445, label: 'C · Chembur', sub: '14–17m' },
} as const

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n))
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function illustrativeStoryWindow(progress: number): {
  stage: 'accepted' | 'reconfirm' | 'diverted'
  phaseLabel: string
  now: number
  destination: string
  earliest: number
  latest: number
  windowState: Decision['window']
  alertStatus: 'accepted' | 'reconfirm'
} {
  if (progress < 0.54) {
    return {
      stage: 'accepted',
      phaseLabel: 'B accepted · +3 min',
      now: START,
      destination: 'B',
      earliest: START + 10 * MIN,
      latest: START + 13 * MIN,
      alertStatus: 'accepted',
      windowState: {
        status: 'confirmed',
        coverage: 'COVERED',
        sourceTier: 'desk',
        margin: 3,
        deadline: START + 16 * MIN,
        responseDeadline: null,
        suggestedThrough: START + 16 * MIN,
        minExtensionMin: 0,
        action: 'Retain approved destination',
      },
    }
  }
  if (progress < 0.8) {
    return {
      stage: 'reconfirm',
      phaseLabel: 'Flood closure · −5 min',
      now: START + 4 * MIN,
      destination: 'B',
      earliest: START + 18 * MIN,
      latest: START + 21 * MIN,
      alertStatus: 'reconfirm',
      windowState: {
        status: 'reconfirm',
        coverage: 'BREACH',
        sourceTier: 'desk',
        margin: -5,
        deadline: START + 16 * MIN,
        responseDeadline: START + 5.5 * MIN,
        suggestedThrough: START + 23 * MIN,
        minExtensionMin: 5,
        action: 'B declines past 17:16 — review backup C',
      },
    }
  }
  return {
    stage: 'diverted',
    phaseLabel: 'Diverted to C · +7 min',
    now: START + 4 * MIN,
    destination: 'C',
    earliest: START + 15 * MIN,
    latest: START + 18 * MIN,
    alertStatus: 'accepted',
    windowState: {
      status: 'confirmed',
      coverage: 'COVERED',
      sourceTier: 'desk',
      margin: 7,
      deadline: START + 25 * MIN,
      responseDeadline: null,
      suggestedThrough: START + 25 * MIN,
      minExtensionMin: 0,
      action: 'Retain approved destination',
    },
  }
}

export function HomeStory() {
  const storyRef = useRef<HTMLDivElement>(null)
  const [activeBeatId, setActiveBeatId] = useState<BeatId>('match')
  const [progress, setProgress] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (reducedMotion) return
    let raf = 0
    const update = () => {
      raf = 0
      const el = storyRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const total = Math.max(1, el.offsetHeight - window.innerHeight)
      const p = clamp01(-rect.top / total)
      setProgress(p)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [reducedMotion])

  const jumpToChapter = (chapter: Chapter) => {
    const el = storyRef.current
    if (!el) return
    const total = Math.max(1, el.offsetHeight - window.innerHeight)
    const targetY = el.offsetTop + total * chapter.jumpAt
    window.scrollTo({ top: targetY, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  const activeBeat = HERO_BEATS.find((b) => b.id === activeBeatId) ?? HERO_BEATS[0]
  const activeChapter =
    CHAPTERS.find((c) => progress >= c.range[0] && progress < c.range[1]) ?? CHAPTERS[3]
  const ill = illustrativeStoryWindow(progress)

  // Deterministic, reversible scroll choreography inside #story (260vh)
  const routeDraw = clamp01(0.45 + progress * 1.4)
  const showFlood = ill.stage !== 'accepted'
  const showC = ill.stage === 'diverted'
  const bPinLabel =
    ill.stage === 'diverted'
      ? 'B · declined'
      : ill.stage === 'reconfirm'
        ? 'B · reconfirm (−5m)'
        : 'B · Sion · 10–13m'
  const showEndingCard = progress >= 0.84

  // Ambulance starts cleanly east of Kurla node (195 + 76 = 271) so it NEVER overlaps Kurla label
  const ambStartX = MAP_NODES.K.x + 76
  let ambX: number = ambStartX
  let ambY: number = MAP_NODES.K.y
  if (progress >= 0.14 && progress < 0.54) {
    const t = clamp01((progress - 0.14) / 0.4)
    ambX = lerp(ambStartX, MAP_NODES.J.x, t)
    ambY = lerp(MAP_NODES.K.y, MAP_NODES.J.y, t)
  } else if (progress >= 0.54 && progress < 0.8) {
    ambX = MAP_NODES.J.x
    ambY = MAP_NODES.J.y
  } else if (progress >= 0.8) {
    const t = clamp01((progress - 0.8) / 0.18)
    ambX = lerp(MAP_NODES.J.x, MAP_NODES.C.x, t)
    ambY = lerp(MAP_NODES.J.y, MAP_NODES.C.y, t)
  }

  return (
    <div className="ia-home aw-hs-root">
      <style>{`
        .aw-hs-root {
          overflow-x: clip;
        }
        .aw-hs-nav {
          position: sticky;
          top: 0;
          z-index: 40;
          background: rgba(245, 245, 240, 0.94);
          backdrop-filter: blur(10px);
          border-bottom: 1px solid var(--border);
          padding: 10px 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
        }
        .aw-hs-nav nav {
          display: flex;
          align-items: center;
          gap: 18px;
          flex-wrap: wrap;
          font-size: 13.5px;
          margin-left: auto;
        }
        .aw-hs-nav-cta {
          padding: 5px 12px;
          border-radius: 7px;
          border: 1px solid var(--forest);
          color: var(--forest);
          font-weight: 650;
          font-size: 13.5px;
          white-space: nowrap;
          background: rgba(255, 255, 255, 0.85);
        }
        .aw-hs-nav-cta:hover {
          background: var(--forest);
          color: #ffffff;
        }

        /* ==================== SIGNATURE IVORY ATLAS HERO SHOWCASE ==================== */
        .aw-hs-hero {
          position: relative;
          overflow: hidden;
          border-bottom: 1px solid var(--border);
          background:
            radial-gradient(ellipse 75% 80% at 82% 20%, rgba(35, 123, 87, 0.08) 0%, transparent 56%),
            linear-gradient(160deg, #fafaf5 0%, #f1f3ec 60%, #e9ede6 100%);
          padding: 26px 28px 24px;
        }
        .aw-hs-hero-backdrop {
          position: absolute;
          inset: 0;
          pointer-events: none;
          overflow: hidden;
        }
        .aw-hs-hero-backdrop img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 46%;
          opacity: 0.14;
          filter: saturate(0.55) contrast(0.92);
          display: block;
        }
        .aw-hs-hero-backdrop::after {
          content: '';
          position: absolute;
          inset: 0;
          background:
            linear-gradient(96deg, rgba(247, 247, 242, 0.96) 0%, rgba(245, 245, 240, 0.82) 48%, rgba(241, 244, 238, 0.72) 100%),
            linear-gradient(180deg, rgba(250, 250, 245, 0.25) 0%, rgba(241, 244, 238, 0.65) 100%);
        }
        .aw-hs-hero-inner {
          position: relative;
          z-index: 2;
          max-width: 1300px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: minmax(310px, 430px) minmax(0, 1fr);
          gap: 28px;
          align-items: center;
        }
        .aw-hs-hero-copy {
          display: flex;
          flex-direction: column;
          gap: 14px;
          min-width: 0;
        }
        .aw-hs-kicker {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: var(--approved);
          display: inline-flex;
          align-items: center;
          gap: 7px;
          flex-wrap: wrap;
        }
        .aw-hs-kicker-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--approved);
          box-shadow: 0 0 0 3px rgba(35, 123, 87, 0.18);
          flex-shrink: 0;
        }
        .aw-hs-hero-copy h1 {
          font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
          font-size: clamp(32px, 3.5vw, 48px);
          line-height: 1.07;
          color: var(--forest);
          letter-spacing: -0.02em;
        }
        .aw-hs-hero-lead {
          font-size: clamp(15px, 1.2vw, 16.5px);
          line-height: 1.5;
          color: #2f4340;
          max-width: 42ch;
        }
        .aw-hs-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 2px;
        }
        .aw-hs-proof-strip {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          padding-top: 14px;
          margin-top: 4px;
          border-top: 1px solid rgba(18, 59, 58, 0.13);
        }
        .aw-hs-proof-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .aw-hs-proof-item strong {
          font-size: 13px;
          font-weight: 750;
          color: var(--forest);
          letter-spacing: -0.01em;
          white-space: nowrap;
        }
        .aw-hs-proof-item span {
          font-size: 11.5px;
          color: var(--muted);
          line-height: 1.3;
        }

        /* Interactive Ivory Transit Atlas Corridor Card */
        .aw-hs-atlas-card {
          background: rgba(255, 255, 255, 0.94);
          border: 1px solid var(--border);
          border-radius: 16px;
          box-shadow: 0 20px 48px rgba(18, 59, 58, 0.11), 0 2px 8px rgba(18, 59, 58, 0.05);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .aw-hs-atlas-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 14px;
          border-bottom: 1px solid var(--border-subtle);
          background: rgba(248, 250, 248, 0.95);
          flex-wrap: wrap;
        }
        .aw-hs-atlas-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex-wrap: wrap;
        }
        .aw-hs-atlas-meta strong {
          font-size: 12px;
          font-weight: 700;
          color: var(--forest);
          white-space: nowrap;
        }
        .aw-hs-atlas-meta span {
          font-size: 11.5px;
          color: var(--muted);
          white-space: nowrap;
        }
        .aw-hs-beat-tabs {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .aw-hs-beat-tab {
          border: 1px solid var(--border);
          background: #ffffff;
          color: #364a47;
          min-height: 27px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 650;
          white-space: nowrap;
          transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
        }
        .aw-hs-beat-tab:hover:not(.is-active) {
          border-color: var(--forest);
          color: var(--forest);
          background: var(--forest-soft);
        }
        .aw-hs-beat-tab.is-active {
          background: var(--forest);
          border-color: var(--forest);
          color: #ffffff;
          box-shadow: 0 2px 8px rgba(18, 59, 58, 0.22);
        }
        .aw-hs-beat-tab.is-active.is-bad {
          background: var(--critical);
          border-color: var(--critical);
          box-shadow: 0 2px 8px rgba(207, 72, 61, 0.26);
        }
        .aw-hs-atlas-map {
          position: relative;
          height: clamp(255px, 38vh, 330px);
          background: #eef0ea;
          overflow: hidden;
        }
        .aw-hs-atlas-map > img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          opacity: 0.88;
          display: block;
        }
        .aw-hs-atlas-map-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(125deg, rgba(245, 245, 240, 0.56) 0%, rgba(245, 245, 240, 0.16) 50%, rgba(245, 245, 240, 0.34) 100%);
          pointer-events: none;
        }
        .aw-hs-atlas-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
        }
        .aw-hs-atlas-badge-bl {
          position: absolute;
          left: 10px;
          bottom: 9px;
          z-index: 4;
          padding: 3px 8px;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.9);
          border: 1px solid var(--border);
          font-size: 10.5px;
          font-weight: 650;
          color: var(--muted);
          letter-spacing: 0.02em;
          pointer-events: none;
        }
        .aw-hs-route-flow {
          animation: aw-hs-dash 1.8s linear infinite;
        }
        .aw-hs-pulse-ring {
          transform-box: fill-box;
          transform-origin: center;
          animation: aw-hs-ring 2.2s ease-out infinite;
        }
        .aw-hs-flood-pulse {
          animation: aw-hs-flood-fade 2s ease-in-out infinite;
        }
        .aw-hs-amb-move {
          transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes aw-hs-dash {
          from { stroke-dashoffset: 36; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes aw-hs-ring {
          0% { opacity: 0.85; transform: scale(0.96); }
          70% { opacity: 0.15; transform: scale(1.24); }
          100% { opacity: 0; transform: scale(1.28); }
        }
        @keyframes aw-hs-flood-fade {
          0%, 100% { opacity: 0.92; }
          50% { opacity: 0.65; }
        }
        .aw-hs-atlas-window {
          border-top: 1px solid var(--border);
          background: #fcfcf9;
        }
        .aw-hs-atlas-window .ia-window-bar {
          border: 0;
          border-radius: 0;
          box-shadow: none;
          background: transparent;
          padding: 9px 14px 8px;
          gap: 6px;
        }
        .aw-hs-atlas-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 14px;
          border-top: 1px solid var(--border-subtle);
          background: var(--surface-subtle);
          font-size: 12px;
          color: #364a47;
        }
        .aw-hs-atlas-foot span {
          min-width: 0;
          line-height: 1.35;
        }
        .aw-hs-atlas-foot a {
          white-space: nowrap;
          font-weight: 650;
          color: var(--forest);
          font-size: 11.5px;
          flex-shrink: 0;
        }

        /* ==================== COMPACT SCROLL STORY (260vh) ==================== */
        .aw-hs-story {
          position: relative;
          height: 260vh;
          z-index: 1;
          border-bottom: 1px solid var(--border);
        }
        .aw-hs-sticky {
          position: sticky;
          top: 49px;
          height: calc(100vh - 49px);
          min-height: 520px;
          overflow: hidden;
          background: #eef0ea;
        }
        .aw-hs-layer {
          position: absolute;
          inset: 0;
          overflow: hidden;
          pointer-events: none;
          clip-path: inset(0);
        }
        .aw-hs-photo {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          display: block;
        }
        .aw-hs-map-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
        }
        .aw-hs-overlay {
          position: relative;
          z-index: 10;
          height: 100%;
          padding: 22px 32px 18px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          pointer-events: none;
        }
        .aw-hs-top-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
        }
        .aw-hs-copy {
          pointer-events: auto;
          max-width: 420px;
          background: rgba(255, 255, 255, 0.93);
          backdrop-filter: blur(8px);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 14px 16px;
          box-shadow: 0 8px 24px rgba(18, 59, 58, 0.08);
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .aw-hs-copy h2 {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: clamp(19px, 1.85vw, 24px);
          line-height: 1.2;
          color: var(--forest);
        }
        .aw-hs-copy p {
          font-size: 13px;
          line-height: 1.45;
          color: #2c403d;
        }
        .aw-hs-stepper {
          pointer-events: auto;
          display: flex;
          flex-direction: column;
          gap: 5px;
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(8px);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 8px 10px;
          box-shadow: 0 4px 16px rgba(18, 59, 58, 0.06);
        }
        .aw-hs-step-btn {
          border: 0;
          background: transparent;
          min-height: 24px;
          padding: 2px 7px;
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11.5px;
          color: var(--muted);
          border-radius: 6px;
          text-align: left;
        }
        .aw-hs-step-btn.is-active {
          color: var(--forest);
          font-weight: 700;
          background: #e6f1ec;
        }
        .aw-hs-step-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #c1cec8;
          flex-shrink: 0;
        }
        .aw-hs-step-btn.is-active .aw-hs-step-dot {
          background: var(--approved);
        }
        .aw-hs-bottom {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }
        .aw-hs-window-dock {
          pointer-events: auto;
          width: min(800px, 100%);
        }
        .aw-hs-ending-card {
          pointer-events: auto;
          background: rgba(255, 255, 255, 0.96);
          border: 1px solid var(--forest);
          border-radius: 12px;
          padding: 14px 16px;
          max-width: 340px;
          box-shadow: 0 10px 28px rgba(18, 59, 58, 0.14);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .aw-hs-ending-card small {
          color: var(--muted);
          font-size: 12px;
        }

        /* Compact 4-card narrative summary for mobile / reduced-motion */
        .aw-hs-mobile-chapters {
          display: none;
          padding: 18px 16px 6px;
          background: var(--canvas);
        }
        .aw-hs-fallback-chapters {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 12px;
        }
        .aw-hs-below {
          position: relative;
          z-index: 2;
          isolation: isolate;
          overflow: hidden;
          background: var(--canvas);
        }
        .aw-hs-seats-below {
          position: relative;
          z-index: 2;
          isolation: isolate;
          overflow: hidden;
          background: #ecefe9;
          border-top: 1px solid var(--border);
        }

        /* ==================== RESPONSIVE & REDUCED MOTION ==================== */
        @media (max-width: 1040px) {
          .aw-hs-hero-inner {
            grid-template-columns: 1fr;
            gap: 20px;
          }
          .aw-hs-hero-copy {
            max-width: 680px;
          }
          .aw-hs-proof-strip {
            max-width: 520px;
          }
        }
        @media (max-width: 820px), (prefers-reduced-motion: reduce) {
          .aw-hs-story {
            display: none;
          }
          .aw-hs-mobile-chapters {
            display: block;
          }
          .aw-hs-nav {
            padding: 10px 14px;
            gap: 12px;
          }
          .aw-hs-nav nav {
            gap: 10px;
            font-size: 12.5px;
          }
          .aw-hs-nav-cta {
            font-size: 12.5px;
          }
          .aw-hs-atlas-foot a {
            display: none;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .aw-hs-route-flow,
          .aw-hs-pulse-ring,
          .aw-hs-flood-pulse {
            animation: none !important;
          }
          .aw-hs-amb-move {
            transition: none !important;
          }
        }
        @media (max-width: 600px) {
          .aw-hs-nav {
            flex-wrap: wrap;
            gap: 8px 12px;
            padding: 8px 14px;
          }
          .aw-hs-nav nav {
            order: 3;
            flex: 1 0 100%;
            margin-left: 0;
            padding-top: 8px;
            border-top: 1px solid var(--border);
            justify-content: space-between;
            flex-wrap: nowrap;
            gap: 10px;
            font-size: 12.5px;
          }
          .aw-hs-nav-cta {
            order: 2;
            margin-left: auto;
            padding: 4px 11px;
            font-size: 12.5px;
          }
          .aw-hs-hero {
            padding: 16px 14px 18px;
          }
          .aw-hs-hero-copy {
            gap: 10px;
          }
          .aw-hs-hero-copy h1 {
            font-size: 27px;
            line-height: 1.1;
          }
          .aw-hs-hero-lead {
            font-size: 14px;
          }
          .aw-hs-actions a {
            flex: 1 1 auto;
          }
          .aw-hs-proof-strip {
            display: none;
          }
          .aw-hs-atlas-head {
            padding: 9px 10px;
            gap: 8px;
          }
          .aw-hs-beat-tabs {
            width: 100%;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 5px;
          }
          .aw-hs-beat-tab {
            text-align: center;
            padding: 4px 6px;
            font-size: 11px;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .aw-hs-atlas-map {
            height: clamp(190px, 50vw, 240px);
          }
          .aw-hs-atlas-window .ia-window-bar {
            padding: 8px 10px 7px;
          }
          .aw-hs-atlas-window .ia-step-strip {
            gap: 7px;
            font-size: 10.5px;
          }
          .aw-hs-atlas-foot {
            padding: 7px 10px;
            font-size: 11.5px;
          }
        }
        @media (max-width: 360px) {
          .aw-hs-nav .ia-home-brand {
            font-size: 14.5px;
            gap: 6px;
          }
          .aw-hs-nav .ia-home-brand svg {
            width: 24px;
            height: 24px;
          }
          .aw-hs-nav-cta {
            padding: 4px 9px;
            font-size: 12px;
          }
          .aw-hs-beat-tab {
            font-size: 10.5px;
          }
        }
      `}</style>

      <header className="aw-hs-nav">
        <a className="ia-home-brand" href="/" style={{ color: 'var(--graphite)' }}>
          <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#237B57" />
            <path fill="none" stroke="white" strokeWidth="2.8" d="M16 6v20M6 16h20" />
            <path fill="#123B3A" d="M13 13h6v6h-6z" />
          </svg>
          <strong>Arrival Window</strong>
        </a>
        <nav aria-label="Homepage sections">
          <a href="#story">How it works</a>
          <a href="#rules">Platform</a>
          <a href="?role=simulation">Simulation</a>
        </nav>
        <a className="aw-hs-nav-cta" href="#seats">
          Choose a workspace
        </a>
      </header>

      {/* Above-the-fold signature interactive Ivory Atlas Hero Showcase */}
      <section className="aw-hs-hero" aria-label="Arrival Window corridor showcase">
        <div className="aw-hs-hero-backdrop" aria-hidden="true">
          <img src="/assets/mumbai-aerial-hero.webp" alt="" />
        </div>

        <div className="aw-hs-hero-inner">
          <div className="aw-hs-hero-copy">
            <span className="aw-hs-kicker">
              <span className="aw-hs-kicker-dot" aria-hidden="true" />
              <span>SYNTHETIC DEMO · MUMBAI CORRIDOR</span>
            </span>
            <h1>The right hospital. Ready when you arrive.</h1>
            <p className="aw-hs-hero-lead">
              Emergency coordination that connects clinical needs, hospital readiness and changing roads.
            </p>
            <div className="aw-hs-actions">
              <a className="ia-btn-primary" href="?role=dispatch&director=1&split=1">
                Run the 75-second demo
              </a>
              <a className="ia-btn-secondary" href="#seats">
                Choose a workspace
              </a>
            </div>
            <div className="aw-hs-proof-strip" aria-label="Key coordination guarantees">
              <div className="aw-hs-proof-item">
                <strong>Hard gates</strong>
                <span>Unknown never passes</span>
              </div>
              <div className="aw-hs-proof-item">
                <strong>+3 → −5 → +7</strong>
                <span>Signed arrival window</span>
              </div>
              <div className="aw-hs-proof-item">
                <strong>0 silent reroutes</strong>
                <span>Human-approved diversion</span>
              </div>
            </div>
          </div>

          {/* Live playable 4-beat Ivory Transit Atlas corridor card */}
          <div className="aw-hs-atlas-card" role="region" aria-label="Interactive Kurla to Sion and Chembur scenario">
            <div className="aw-hs-atlas-head">
              <div className="aw-hs-atlas-meta">
                <strong>Illustrative Mumbai corridor</strong>
                <span>Kurla → Sion → Chembur</span>
              </div>
              <div className="aw-hs-beat-tabs" role="tablist" aria-label="Scenario beats">
                {HERO_BEATS.map((beat) => {
                  const isActive = beat.id === activeBeat.id
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={
                        'aw-hs-beat-tab' +
                        (isActive ? ' is-active' : '') +
                        (beat.tone === 'bad' && isActive ? ' is-bad' : '')
                      }
                      onClick={() => setActiveBeatId(beat.id)}
                    >
                      {beat.pill}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="aw-hs-atlas-map">
              <img src="/assets/mumbai-ivory-map.webp" alt="" aria-hidden="true" />
              <div className="aw-hs-atlas-map-scrim" aria-hidden="true" />

              <svg
                viewBox="0 0 960 440"
                preserveAspectRatio="xMidYMid meet"
                className="aw-hs-atlas-svg"
                role="img"
                aria-label="Illustrative Mumbai corridor from Kurla to B Sion and C Chembur"
              >
                <defs>
                  <pattern
                    id="aw-hs-hero-flood-hatch"
                    width="12"
                    height="12"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line x1="0" y1="0" x2="0" y2="12" stroke="#CF483D" strokeWidth="4" />
                  </pattern>
                  <filter id="aw-hs-hero-pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#123B3A" floodOpacity="0.18" />
                  </filter>
                </defs>

                {/* Base corridor network */}
                <path
                  d={`M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.B.x} ${HERO_NODES.B.y}`}
                  fill="none"
                  stroke="#94A8A1"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.L.x} ${HERO_NODES.L.y} L${HERO_NODES.B.x} ${HERO_NODES.B.y}`}
                  fill="none"
                  stroke="#A8B8B2"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.C.x} ${HERO_NODES.C.y}`}
                  fill="none"
                  stroke="#94A8A1"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.A.x} ${HERO_NODES.A.y}`}
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                />
                <path
                  d={`M${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.A.x} ${HERO_NODES.A.y}`}
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                />

                {/* Active green route (with subtle live dash flow) */}
                <path
                  d={
                    activeBeat.activeTarget === 'C'
                      ? `M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.C.x} ${HERO_NODES.C.y}`
                      : `M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.B.x} ${HERO_NODES.B.y}`
                  }
                  fill="none"
                  stroke={activeBeat.tone === 'bad' ? '#B7791F' : '#237B57'}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={activeBeat.tone === 'bad' ? '0.42' : '0.92'}
                />
                {activeBeat.tone !== 'bad' && (
                  <path
                    d={
                      activeBeat.activeTarget === 'C'
                        ? `M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.C.x} ${HERO_NODES.C.y}`
                        : `M${HERO_NODES.K.x} ${HERO_NODES.K.y} L${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.B.x} ${HERO_NODES.B.y}`
                    }
                    fill="none"
                    stroke="#D9F2E6"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray="10 26"
                    className="aw-hs-route-flow"
                  />
                )}

                {/* Backup slate dashed route to C when B is targeted */}
                {activeBeat.activeTarget === 'B' && (
                  <path
                    d={`M${HERO_NODES.J.x} ${HERO_NODES.J.y} L${HERO_NODES.C.x} ${HERO_NODES.C.y}`}
                    fill="none"
                    stroke="#6B7F94"
                    strokeWidth="5"
                    strokeDasharray="10 8"
                    strokeLinecap="round"
                  />
                )}

                {/* Flood closure hatch band & pulsing badge on J -> B */}
                {activeBeat.showFlood && (
                  <g className="aw-hs-flood-pulse">
                    <line
                      x1={HERO_NODES.J.x + 20}
                      y1={HERO_NODES.J.y - 2}
                      x2={HERO_NODES.B.x - 22}
                      y2={HERO_NODES.B.y + 2}
                      stroke="url(#aw-hs-hero-flood-hatch)"
                      strokeWidth="24"
                      opacity="0.52"
                      strokeLinecap="round"
                    />
                    <line
                      x1={HERO_NODES.J.x}
                      y1={HERO_NODES.J.y}
                      x2={HERO_NODES.B.x}
                      y2={HERO_NODES.B.y}
                      stroke="#CF483D"
                      strokeWidth="6.5"
                      strokeDasharray="10 8"
                      strokeLinecap="round"
                    />
                    <g transform="translate(596 212)" filter="url(#aw-hs-hero-pin-shadow)">
                      <rect x="-74" y="-16" width="148" height="32" rx="8" fill="#CF483D" />
                      <text
                        y="5"
                        textAnchor="middle"
                        fontSize="13.5"
                        fontWeight="700"
                        fill="#FFFFFF"
                        letterSpacing="0.04em"
                      >
                        FLOODED · 17:04
                      </text>
                    </g>
                  </g>
                )}

                {/* Junction nodes */}
                <g transform={`translate(${HERO_NODES.K.x} ${HERO_NODES.K.y})`}>
                  <circle r="10" fill="#FFFFFF" stroke="#263331" strokeWidth="3.8" />
                  <text
                    y="38"
                    textAnchor="middle"
                    fontSize="15.5"
                    fontWeight="700"
                    fill="#263331"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {HERO_NODES.K.label}
                  </text>
                </g>
                <g transform={`translate(${HERO_NODES.J.x} ${HERO_NODES.J.y})`}>
                  <circle r="10" fill="#FFFFFF" stroke="#263331" strokeWidth="3.8" />
                  <text
                    y="46"
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="700"
                    fill="#263331"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {HERO_NODES.J.label}
                  </text>
                </g>
                <g transform={`translate(${HERO_NODES.L.x} ${HERO_NODES.L.y})`}>
                  <circle r="8" fill="#FFFFFF" stroke="#526461" strokeWidth="3" />
                  <text
                    y="-19"
                    textAnchor="middle"
                    fontSize="13.5"
                    fontWeight="650"
                    fill="#405366"
                    stroke="#F5F5F0"
                    strokeWidth="4.5"
                    paintOrder="stroke"
                  >
                    {HERO_NODES.L.label}
                  </text>
                </g>

                {/* Facility A · BKC (excluded, no slot) */}
                <g transform={`translate(${HERO_NODES.A.x} ${HERO_NODES.A.y})`} filter="url(#aw-hs-hero-pin-shadow)">
                  <circle r="18" fill="#FFFFFF" stroke="#CF483D" strokeWidth="4.5" />
                  <text y="5.5" textAnchor="middle" fontSize="15" fontWeight="700" fill="#263331">
                    A
                  </text>
                  <g transform="translate(0 -42)">
                    <rect x="-78" y="-15" width="156" height="30" rx="15" fill="#FFFFFF" stroke="#E8B5B0" strokeWidth="2" />
                    <text y="4.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#CF483D">
                      A · BKC · no slot
                    </text>
                  </g>
                </g>

                {/* Facility B · Sion */}
                <g transform={`translate(${HERO_NODES.B.x} ${HERO_NODES.B.y})`} filter="url(#aw-hs-hero-pin-shadow)">
                  {activeBeat.activeTarget === 'B' && (
                    <circle
                      r="30"
                      fill="none"
                      stroke={activeBeat.tone === 'bad' ? '#CF483D' : '#237B57'}
                      strokeWidth="3"
                      className="aw-hs-pulse-ring"
                    />
                  )}
                  <circle
                    r="21"
                    fill={activeBeat.activeTarget === 'C' ? '#FFFFFF' : '#123B3A'}
                    stroke={activeBeat.showFlood ? '#CF483D' : '#237B57'}
                    strokeWidth="4.8"
                  />
                  <text
                    y="5.5"
                    textAnchor="middle"
                    fontSize="15.5"
                    fontWeight="700"
                    fill={activeBeat.activeTarget === 'C' ? '#263331' : '#FFFFFF'}
                  >
                    B
                  </text>
                  <g transform="translate(0 -46)">
                    <rect
                      x="-83"
                      y="-15"
                      width="166"
                      height="30"
                      rx="15"
                      fill="#FFFFFF"
                      stroke={activeBeat.showFlood ? '#E8B5B0' : '#B9D6C9'}
                      strokeWidth="2"
                    />
                    <text
                      y="4.5"
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fill={activeBeat.showFlood ? '#CF483D' : '#123B3A'}
                    >
                      {activeBeat.bLabel}
                    </text>
                  </g>
                </g>

                {/* Facility C · Chembur */}
                <g transform={`translate(${HERO_NODES.C.x} ${HERO_NODES.C.y})`} filter="url(#aw-hs-hero-pin-shadow)">
                  {activeBeat.activeTarget === 'C' && (
                    <circle r="30" fill="none" stroke="#237B57" strokeWidth="3" className="aw-hs-pulse-ring" />
                  )}
                  <circle
                    r="21"
                    fill={activeBeat.activeTarget === 'C' ? '#123B3A' : '#FFFFFF'}
                    stroke={activeBeat.activeTarget === 'C' ? '#237B57' : '#6B7F94'}
                    strokeWidth="4.8"
                  />
                  <text
                    y="5.5"
                    textAnchor="middle"
                    fontSize="15.5"
                    fontWeight="700"
                    fill={activeBeat.activeTarget === 'C' ? '#FFFFFF' : '#263331'}
                  >
                    C
                  </text>
                  <g transform="translate(0 44)">
                    <rect
                      x="-90"
                      y="-15"
                      width="180"
                      height="30"
                      rx="15"
                      fill="#FFFFFF"
                      stroke={activeBeat.activeTarget === 'C' ? '#237B57' : '#CBD5DC'}
                      strokeWidth="2"
                    />
                    <text
                      y="4.5"
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight="700"
                      fill={activeBeat.activeTarget === 'C' ? '#237B57' : '#405366'}
                    >
                      {activeBeat.cLabel}
                    </text>
                  </g>
                </g>

                {/* Transparent isometric ambulance gliding cleanly between beats */}
                <g
                  className="aw-hs-amb-move"
                  style={{ transform: `translate(${activeBeat.ambX}px, ${activeBeat.ambY}px)` }}
                >
                  <ellipse cx="0" cy="14" rx="28" ry="10" fill="#123B3A" opacity="0.18" />
                  <image
                    href="/assets/ambulance-iso.png"
                    x="-40"
                    y="-46"
                    width="80"
                    height="66"
                    preserveAspectRatio="xMidYMid meet"
                  />
                </g>
              </svg>

              <span className="aw-hs-atlas-badge-bl">Synthetic demo</span>
            </div>

            {/* Live compact illustrative WindowBar docked inside card */}
            <div className="aw-hs-atlas-window">
              <WindowBar
                compact
                illustrative
                now={activeBeat.now}
                destination={activeBeat.destination}
                journey={activeBeat.journey}
                earliest={activeBeat.earliest}
                latest={activeBeat.latest}
                windowState={activeBeat.windowState}
                options={activeBeat.options}
                alert={activeBeat.alert}
              />
            </div>

            <div className="aw-hs-atlas-foot">
              <span>
                <strong style={{ color: 'var(--forest)' }}>{activeBeat.kicker}:</strong> {activeBeat.summary}
              </span>
              <a href="#story">Scroll story ↓</a>
            </div>
          </div>
        </div>
      </section>

      {/* Sleek compact scroll-driven deep-dive (desktop + motion enabled, 260vh) */}
      <section
        id="story"
        ref={storyRef}
        className="aw-hs-story"
        aria-label="Mumbai corridor scroll walkthrough"
      >
        <div className="aw-hs-sticky">
          <div className="aw-hs-layer">
            <img
              src="/assets/mumbai-ivory-map.webp"
              alt="Architectural ivory relief map of Mumbai corridor"
              className="aw-hs-photo"
              style={{ opacity: 0.9 }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(125deg, rgba(245, 245, 240, 0.72) 0%, rgba(245, 245, 240, 0.14) 48%, rgba(245, 245, 240, 0.28) 100%)',
              }}
            />

            <svg
              viewBox="0 0 1200 680"
              preserveAspectRatio="xMidYMid meet"
              className="aw-hs-map-svg"
              role="img"
              aria-label="Simulated directed corridor from Kurla to B Sion and C Chembur"
            >
              <defs>
                <pattern
                  id="aw-hs-story-flood-hatch"
                  width="12"
                  height="12"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="12" stroke="#CF483D" strokeWidth="4" />
                </pattern>
                <filter id="aw-hs-story-pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#123B3A" floodOpacity="0.18" />
                </filter>
              </defs>

              <g>
                {/* Base corridor network */}
                <path
                  d={`M${MAP_NODES.K.x} ${MAP_NODES.K.y} L${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.B.x} ${MAP_NODES.B.y}`}
                  fill="none"
                  stroke="#94A8A1"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.L.x} ${MAP_NODES.L.y} L${MAP_NODES.B.x} ${MAP_NODES.B.y}`}
                  fill="none"
                  stroke="#A8B8B2"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.C.x} ${MAP_NODES.C.y}`}
                  fill="none"
                  stroke="#94A8A1"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d={`M${MAP_NODES.K.x} ${MAP_NODES.K.y} L${MAP_NODES.A.x} ${MAP_NODES.A.y}`}
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="3.5"
                  strokeDasharray="6 6"
                />
                <path
                  d={`M${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.A.x} ${MAP_NODES.A.y}`}
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="3.5"
                  strokeDasharray="6 6"
                />

                {/* Active green route */}
                <path
                  d={
                    showC
                      ? `M${MAP_NODES.K.x} ${MAP_NODES.K.y} L${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.C.x} ${MAP_NODES.C.y}`
                      : `M${MAP_NODES.K.x} ${MAP_NODES.K.y} L${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.B.x} ${MAP_NODES.B.y}`
                  }
                  fill="none"
                  stroke="#237B57"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={100 - routeDraw * 100}
                />

                {/* Alternate slate backup preview when B is active */}
                {!showC && (
                  <path
                    d={`M${MAP_NODES.J.x} ${MAP_NODES.J.y} L${MAP_NODES.C.x} ${MAP_NODES.C.y}`}
                    fill="none"
                    stroke="#6B7F94"
                    strokeWidth="5.5"
                    strokeDasharray="12 9"
                    strokeLinecap="round"
                  />
                )}

                {/* Flood closure red hatch band on J -> B */}
                {showFlood && (
                  <g>
                    <line
                      x1={MAP_NODES.J.x + 18}
                      y1={MAP_NODES.J.y - 2}
                      x2={MAP_NODES.B.x - 18}
                      y2={MAP_NODES.B.y + 2}
                      stroke="url(#aw-hs-story-flood-hatch)"
                      strokeWidth="26"
                      opacity="0.48"
                      strokeLinecap="round"
                    />
                    <line
                      x1={MAP_NODES.J.x}
                      y1={MAP_NODES.J.y}
                      x2={MAP_NODES.B.x}
                      y2={MAP_NODES.B.y}
                      stroke="#CF483D"
                      strokeWidth="7"
                      strokeDasharray="11 9"
                      strokeLinecap="round"
                    />
                    <g transform="translate(740 312)" filter="url(#aw-hs-story-pin-shadow)">
                      <rect x="-78" y="-17" width="156" height="34" rx="8" fill="#CF483D" />
                      <text
                        y="5"
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="700"
                        fill="#FFFFFF"
                        letterSpacing="0.04em"
                      >
                        FLOODED · 17:04
                      </text>
                    </g>
                  </g>
                )}

                {/* Kurla node — label offset cleanly left-below so ambulance never overlaps it */}
                <g transform={`translate(${MAP_NODES.K.x} ${MAP_NODES.K.y})`}>
                  <circle r="11" fill="#FFFFFF" stroke="#263331" strokeWidth="4" />
                  <text
                    x="-8"
                    y="46"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill="#263331"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {MAP_NODES.K.label}
                  </text>
                </g>

                {/* Kurla Jct & LBS Marg */}
                <g transform={`translate(${MAP_NODES.J.x} ${MAP_NODES.J.y})`}>
                  <circle r="11" fill="#FFFFFF" stroke="#263331" strokeWidth="4" />
                  <text
                    y="46"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill="#263331"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {MAP_NODES.J.label}
                  </text>
                </g>
                <g transform={`translate(${MAP_NODES.L.x} ${MAP_NODES.L.y})`}>
                  <circle r="11" fill="#FFFFFF" stroke="#263331" strokeWidth="4" />
                  <text
                    y="-22"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill="#263331"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {MAP_NODES.L.label}
                  </text>
                </g>

                {/* Facility A · BKC */}
                <g transform={`translate(${MAP_NODES.A.x} ${MAP_NODES.A.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  <circle r="20" fill="#FFFFFF" stroke="#CF483D" strokeWidth="5" />
                  <text y="6" textAnchor="middle" fontSize="16" fontWeight="700" fill="#263331">
                    A
                  </text>
                  <g transform="translate(0 -44)">
                    <rect x="-82" y="-16" width="164" height="32" rx="16" fill="#FFFFFF" stroke="#E8B5B0" strokeWidth="2" />
                    <text y="5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#CF483D">
                      A · BKC · no slot
                    </text>
                  </g>
                </g>

                {/* Facility B · Sion */}
                <g transform={`translate(${MAP_NODES.B.x} ${MAP_NODES.B.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  {!showC && (
                    <circle r="31" fill="none" stroke="#237B57" strokeWidth="3" strokeDasharray="7 5" opacity="0.7" />
                  )}
                  <circle
                    r="22"
                    fill={showC ? '#FFFFFF' : '#123B3A'}
                    stroke={showFlood ? '#CF483D' : '#237B57'}
                    strokeWidth="5"
                  />
                  <text
                    y="6"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill={showC ? '#263331' : '#FFFFFF'}
                  >
                    B
                  </text>
                  <g transform="translate(0 -46)">
                    <rect x="-78" y="-16" width="156" height="32" rx="16" fill="#FFFFFF" stroke={showFlood ? '#E8B5B0' : '#B9D6C9'} strokeWidth="2" />
                    <text y="5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill={showFlood ? '#CF483D' : '#123B3A'}>
                      {bPinLabel}
                    </text>
                  </g>
                </g>

                {/* Facility C · Chembur */}
                <g transform={`translate(${MAP_NODES.C.x} ${MAP_NODES.C.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  {showC && (
                    <circle r="31" fill="none" stroke="#237B57" strokeWidth="3" strokeDasharray="7 5" opacity="0.7" />
                  )}
                  <circle
                    r="22"
                    fill={showC ? '#123B3A' : '#FFFFFF'}
                    stroke={showC ? '#237B57' : '#6B7F94'}
                    strokeWidth="5"
                  />
                  <text
                    y="6"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill={showC ? '#FFFFFF' : '#263331'}
                  >
                    C
                  </text>
                  <g transform="translate(0 44)">
                    <rect x="-92" y="-16" width="184" height="32" rx="16" fill="#FFFFFF" stroke={showC ? '#237B57' : '#CBD5DC'} strokeWidth="2" />
                    <text y="5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill={showC ? '#237B57' : '#405366'}>
                      {showC ? 'C · Chembur · +7m' : 'C · Chembur · 14–17m'}
                    </text>
                  </g>
                </g>

                {/* Transparent isometric ambulance gliding cleanly along the corridor */}
                <g transform={`translate(${ambX} ${ambY})`}>
                  <ellipse cx="0" cy="14" rx="30" ry="10" fill="#123B3A" opacity="0.18" />
                  <image
                    href="/assets/ambulance-iso.png"
                    x="-44"
                    y="-50"
                    width="88"
                    height="72"
                    preserveAspectRatio="xMidYMid meet"
                  />
                </g>
              </g>
            </svg>
          </div>

          <div className="aw-hs-overlay">
            <div className="aw-hs-top-row">
              <div className="aw-hs-copy">
                <span className="aw-hs-kicker">
                  <span>{activeChapter.kicker}</span>
                  <span className="ia-chip ia-chip-neutral" style={{ fontSize: 11 }}>
                    {ill.phaseLabel}
                  </span>
                </span>
                <h2>{activeChapter.title}</h2>
                <p>{activeChapter.body}</p>
              </div>

              <div className="aw-hs-stepper" role="navigation" aria-label="Story chapters">
                {CHAPTERS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={'aw-hs-step-btn' + (activeChapter.id === ch.id ? ' is-active' : '')}
                    onClick={() => jumpToChapter(ch)}
                  >
                    <span className="aw-hs-step-dot" aria-hidden="true" />
                    <span>{ch.kicker.replace(/^\d+ · /, '')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="aw-hs-bottom">
              <div className="aw-hs-window-dock">
                <WindowBar
                  now={ill.now}
                  destination={ill.destination}
                  journey={showEndingCard ? 'arrived' : 'enroute'}
                  earliest={ill.earliest}
                  latest={ill.latest}
                  windowState={ill.windowState}
                  illustrative
                  alert={{
                    id: 'story-ill-1',
                    facility: ill.destination,
                    status: ill.alertStatus,
                    sentAt: START,
                    replyBy: START + 90_000,
                    until: ill.windowState.deadline,
                  }}
                />
              </div>

              {showEndingCard && (
                <div className="aw-hs-ending-card">
                  <span className="ia-chip ia-chip-ok" style={{ alignSelf: 'flex-start' }}>
                    Synthetic demo
                  </span>
                  <strong>Try the live persisted workflow</strong>
                  <small>
                    Real SQLite state machine across 5 role views. No sign-in, no live patient data.
                  </small>
                  <div className="aw-hs-actions">
                    <a className="ia-btn-primary ia-btn-sm" href="?role=dispatch&director=1&split=1">
                      Open Demo Director
                    </a>
                    <a className="ia-btn-secondary ia-btn-sm" href="#seats">
                      Pick a role
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Compact 4-step narrative grid shown on mobile & prefers-reduced-motion */}
      <section className="aw-hs-mobile-chapters" aria-label="Four-step corridor summary">
        <div className="ia-home-container">
          <div className="aw-hs-fallback-chapters">
            {CHAPTERS.map((ch) => (
              <article key={ch.id} className="ia-card">
                <span className="aw-hs-kicker">{ch.kicker}</span>
                <h3>{ch.title}</h3>
                <p className="ia-muted">{ch.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Quick-read rules & data provenance */}
      <section id="rules" className="ia-home-section aw-hs-below">
        <div className="ia-home-container">
          <h2>How matching and Arrival Window work</h2>
          <p className="ia-home-lead">
            Synthetic Mumbai scenario. Decision support for trained crews and dispatchers; never delays care or
            claims clinical efficacy.
          </p>
          <div className="ia-rules-grid">
            <article className="ia-card">
              <h3>1. Hard capability &amp; freshness gates</h3>
              <p>Unknown is not zero; stale is not fresh. A facility without a required slot or fresh report never qualifies.</p>
            </article>
            <article className="ia-card">
              <h3>2. Signed Arrival Window</h3>
              <p>Margin = commitment deadline minus latest route ETA. Bands: COVERED (&gt;2m), TIGHT (0–2m), BREACH (&lt;0m).</p>
            </article>
            <article className="ia-card">
              <h3>3. Human-approved diversion</h3>
              <p>Flooding triggers reconfirmation and computes alternatives from current position. Never silently switches hospital.</p>
            </article>
            <article className="ia-card">
              <h3>4. Care-first handoff</h3>
              <p>Missing or expired digital acceptance never blocks clinical handoff; crew records an audited exception for dispatch review.</p>
            </article>
          </div>

          <div className="ia-provenance-box">
            <h3>Data provenance &amp; simulation boundaries</h3>
            <table>
              <thead>
                <tr>
                  <th>Layer</th>
                  <th>Source in this prototype</th>
                  <th>Production boundary</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Road graph &amp; flood closures</td>
                  <td>Simulated directed Mumbai corridor (Kurla–BKC–Sion–Chembur–Parel)</td>
                  <td>Plug in OSRM / GraphHopper + traffic feed</td>
                </tr>
                <tr>
                  <td>Facility readiness</td>
                  <td>Simulated feed + manual desk updates + dispatcher phone attestation</td>
                  <td>Hospital census / duty roster integration</td>
                </tr>
                <tr>
                  <td>Vehicle position</td>
                  <td>Simulated clock + manual checkpoint + opt-in browser Device GPS</td>
                  <td>MDT / fleet telemetry</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Choose your seat — 6 role cards with distinct workspace badges */}
      <section id="seats" className="ia-home-section aw-hs-seats-below">
        <div className="ia-home-container">
          <div className="ia-seats-head">
            <div>
              <h2>Choose your seat</h2>
              <p>Demo access, no sign-in · Scoped server projections.</p>
            </div>
            <a className="ia-btn-primary" href="?role=dispatch&director=1">
              Auto-play with Demo Director
            </a>
          </div>
          <div className="ia-seats-grid">
            <a className="ia-seat-card" href="?role=dispatch">
              <span className="ia-chip ia-chip-neutral" style={{ alignSelf: 'flex-start' }}>
                Command view
              </span>
              <h3>Dispatcher</h3>
              <p>Compare candidates, approve destinations, phone-verify silent desks, manage diversions.</p>
              <small>Cannot see: private patient identifiers (opaque case IDs only).</small>
            </a>
            <a className="ia-seat-card" href="?role=desk&facility=B">
              <span className="ia-chip ia-chip-tier" style={{ alignSelf: 'flex-start' }}>
                Receiving desk
              </span>
              <h3>Hospital desk (B · Sion)</h3>
              <p>Acknowledge pre-alerts, accept through a deadline, extend or decline.</p>
              <small>Cannot see: other hospitals&apos; routes, alerts, or fleet queues.</small>
            </a>
            <a className="ia-seat-card" href="?role=crew">
              <span className="ia-chip ia-chip-neutral" style={{ alignSelf: 'flex-start' }}>
                Field tablet
              </span>
              <h3>Clinical crew</h3>
              <p>Edit required resources, report arrival, record care-first handoff or refusal.</p>
              <small>Cannot see: full hospital census tables or simulation controls.</small>
            </a>
            <a className="ia-seat-card" href="?role=driver">
              <span className="ia-chip ia-chip-neutral" style={{ alignSelf: 'flex-start' }}>
                Turn-by-turn
              </span>
              <h3>Driver</h3>
              <p>Follow approved route &amp; ETA, acknowledge route changes, opt-in Device GPS.</p>
              <small>Cannot see: hospital tables, clinical notes, or admin sidebars.</small>
            </a>
            <a className="ia-seat-card" href="?role=simulation">
              <span className="ia-chip ia-chip-phone" style={{ alignSelf: 'flex-start' }}>
                Counterfactual lab
              </span>
              <h3>Simulation lab</h3>
              <p>Trigger flood/peak/closures, run Break It scenarios, inspect stage-bound checks &amp; benchmarks.</p>
              <small>Lab controls are isolated from operational role views.</small>
            </a>
            <a className="ia-seat-card" href="?role=dispatch&director=1&split=1">
              <span className="ia-chip ia-chip-ok" style={{ alignSelf: 'flex-start' }}>
                Recommended · 75s demo
              </span>
              <h3>Split-view Demo Director</h3>
              <p>Run the 6-step +3 → −5 → +7 replay with Dispatcher and Desk side-by-side.</p>
              <small>Executes real persisted API transitions on SQLite.</small>
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
