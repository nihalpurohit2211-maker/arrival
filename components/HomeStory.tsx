'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MIN, START } from '../src/domain.ts'
import type { Decision } from '../src/domain.ts'
import { WindowBar } from './WindowBar'

type ChapterId = 'descend' | 'match' | 'adapt' | 'arrive'

type Chapter = {
  id: ChapterId
  label: string
  range: [number, number]
  jumpAt: number
  kicker: string
  title: string
  body: string
}

const CHAPTERS: Chapter[] = [
  {
    id: 'descend',
    label: 'DESCEND',
    range: [0, 0.28],
    jumpAt: 0.0,
    kicker: '01 · DESCEND · 17:00',
    title: 'From aerial Mumbai into the live corridor',
    body: 'Hard capability and freshness gates exclude A · BKC (no slot) before a single route is committed. B · Sion qualifies at 10–13 min; C · Chembur backs up.',
  },
  {
    id: 'match',
    label: 'MATCH',
    range: [0.28, 0.56],
    jumpAt: 0.42,
    kicker: '02 · MATCH · 17:00',
    title: 'B · Sion accepts through 17:16 (+3 min covered)',
    body: 'Every seat sees the same signed commitment deadline and evidence tier — never an unverified bed feed masquerading as acceptance.',
  },
  {
    id: 'adapt',
    label: 'ADAPT',
    range: [0.56, 0.8],
    jumpAt: 0.67,
    kicker: '03 · FLOOD & BREACH · 17:04',
    title: 'Waterlogging at 17:04 triggers a −5 min breach',
    body: 'Flooding closes the Kurla low road; detouring pushes latest ETA to 17:21 (−5 min BREACH). B declines past 17:16 and dispatch reviews backup C.',
  },
  {
    id: 'arrive',
    label: 'ARRIVE',
    range: [0.8, 1.01],
    jumpAt: 0.93,
    kicker: '04 · ARRIVE · 17:04',
    title: 'Human-approved diversion restores +7 min margin',
    body: 'The ambulance glides onto the approved green corridor to C · Chembur. The desk prepares the right team, the crew records handoff, and zero silent reroutes occur.',
  },
]

type Pt = { x: number; y: number }

// Scroll story corridor layout (1200x680) aligned to shared CORRIDOR_NORM ratios
const MAP_NODES = {
  K: { x: 262, y: 358, label: 'Kurla' },
  J: { x: 536, y: 306, label: 'Kurla Jct' },
  A: { x: 366, y: 163, label: 'A · BKC', sub: 'no slot' },
  L: { x: 678, y: 154, label: 'LBS Marg' },
  B: { x: 797, y: 245, label: 'B · Sion', sub: '10–13m' },
  C: { x: 862, y: 434, label: 'C · Chembur', sub: '14–17m' },
} as const

// Curved corridor control points aligned to shared quiet-zone geometry
const CURVES = {
  KJ: { p0: MAP_NODES.K, p1: { x: 396, y: 318 }, p2: MAP_NODES.J },
  JB: { p0: MAP_NODES.J, p1: { x: 678, y: 306 }, p2: MAP_NODES.B },
  JC: { p0: MAP_NODES.J, p1: { x: 672, y: 404 }, p2: MAP_NODES.C },
  JLB: { p0: MAP_NODES.J, p1: { x: 682, y: 120 }, p2: MAP_NODES.B },
  KA: { p0: MAP_NODES.K, p1: { x: 278, y: 248 }, p2: MAP_NODES.A },
  JA: { p0: MAP_NODES.J, p1: { x: 446, y: 248 }, p2: MAP_NODES.A },
} as const

// Smooth alternate path through LBS Marg waypoint
const JLB_PATH = `M${MAP_NODES.J.x} ${MAP_NODES.J.y} Q588 206 ${MAP_NODES.L.x} ${MAP_NODES.L.y} Q748 162 ${MAP_NODES.B.x} ${MAP_NODES.B.y}`

function quadD(c: { p0: Pt; p1: Pt; p2: Pt }): string {
  return `M${c.p0.x} ${c.p0.y} Q${c.p1.x} ${c.p1.y} ${c.p2.x} ${c.p2.y}`
}

function quadPoint(c: { p0: Pt; p1: Pt; p2: Pt }, t: number): Pt {
  const u = 1 - t
  return {
    x: u * u * c.p0.x + 2 * u * t * c.p1.x + t * t * c.p2.x,
    y: u * u * c.p0.y + 2 * u * t * c.p1.y + t * t * c.p2.y,
  }
}

function quadTangent(c: { p0: Pt; p1: Pt; p2: Pt }, t: number): Pt {
  return {
    x: 2 * (1 - t) * (c.p1.x - c.p0.x) + 2 * t * (c.p2.x - c.p1.x),
    y: 2 * (1 - t) * (c.p1.y - c.p0.y) + 2 * t * (c.p2.y - c.p1.y),
  }
}

function ambulanceSpriteForTangent(dx: number, dy: number): string {
  if (dx >= 0 && dy < 0) return '/assets/amb-ne.webp'
  if (dx >= 0 && dy >= 0) return '/assets/amb-se.webp'
  if (dx < 0 && dy >= 0) return '/assets/amb-sw.webp'
  return '/assets/amb-nw.webp'
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function smoothstep(t: number): number {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function illustrativeStoryWindow(progress: number): {
  stage: 'accepted' | 'reconfirm' | 'diverted'
  hudText: string
  phaseLabel: string
  now: number
  destination: string
  earliest: number
  latest: number
  windowState: Decision['window']
  alertStatus: 'accepted' | 'reconfirm'
  tone: 'ok' | 'bad'
} {
  if (progress < 0.56) {
    return {
      stage: 'accepted',
      hudText: '17:00 · En route to B · Sion (+3m)',
      phaseLabel: 'B accepted · +3 min',
      now: START,
      destination: 'B',
      earliest: START + 10 * MIN,
      latest: START + 13 * MIN,
      alertStatus: 'accepted',
      tone: 'ok',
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
      hudText: '17:04 · Flood closure · Breach (−5m)',
      phaseLabel: 'Flood closure · −5 min',
      now: START + 4 * MIN,
      destination: 'B',
      earliest: START + 18 * MIN,
      latest: START + 21 * MIN,
      alertStatus: 'reconfirm',
      tone: 'bad',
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
    hudText: '17:04 · Approved diversion → C · Chembur (+7m)',
    phaseLabel: 'Diverted to C · +7 min',
    now: START + 4 * MIN,
    destination: 'C',
    earliest: START + 15 * MIN,
    latest: START + 18 * MIN,
    alertStatus: 'accepted',
    tone: 'ok',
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
  const playRafRef = useRef<number>(0)
  const isPlayingRef = useRef(false)
  const [progress, setProgress] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const stopPlayback = useCallback(() => {
    if (playRafRef.current) {
      cancelAnimationFrame(playRafRef.current)
      playRafRef.current = 0
    }
    if (isPlayingRef.current) {
      isPlayingRef.current = false
      setIsPlaying(false)
    }
  }, [])

  // Track scroll position deterministically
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

  // Cancel auto-play cleanly when user manually scrolls via wheel or touch
  useEffect(() => {
    const onManualInput = () => {
      if (isPlayingRef.current) stopPlayback()
    }
    window.addEventListener('wheel', onManualInput, { passive: true })
    window.addEventListener('touchstart', onManualInput, { passive: true })
    return () => {
      window.removeEventListener('wheel', onManualInput)
      window.removeEventListener('touchstart', onManualInput)
      stopPlayback()
    }
  }, [stopPlayback])

  const startOrTogglePlayback = () => {
    if (isPlayingRef.current) {
      stopPlayback()
      return
    }
    const el = storyRef.current
    if (!el) return
    const total = Math.max(1, el.offsetHeight - window.innerHeight)
    const startY = el.offsetTop
    const currentP = clamp01((window.scrollY - startY) / total)
    const fromP = currentP >= 0.96 ? 0 : currentP
    const remaining = Math.max(0.08, 1 - fromP)
    const durationMs = 12000 * remaining

    if (currentP >= 0.96) {
      window.scrollTo(0, startY)
    }

    isPlayingRef.current = true
    setIsPlaying(true)
    const t0 = performance.now()

    const tick = (now: number) => {
      if (!isPlayingRef.current) return
      const elapsed = now - t0
      const u = clamp01(elapsed / durationMs)
      const eased = easeInOutSine(u)
      const nextP = lerp(fromP, 1, eased)
      window.scrollTo(0, startY + nextP * total)
      if (u < 1) {
        playRafRef.current = requestAnimationFrame(tick)
      } else {
        stopPlayback()
      }
    }
    playRafRef.current = requestAnimationFrame(tick)
  }

  const jumpToChapter = (chapter: Chapter) => {
    stopPlayback()
    const el = storyRef.current
    if (!el) return
    const total = Math.max(1, el.offsetHeight - window.innerHeight)
    const targetY = el.offsetTop + total * chapter.jumpAt
    window.scrollTo({ top: targetY, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  const activeChapter =
    CHAPTERS.find((c) => progress >= c.range[0] && progress < c.range[1]) ?? CHAPTERS[3]
  const ill = illustrativeStoryWindow(progress)

  // ==================== CINEMATIC ZOOM-DESCENT (0.00 -> 0.28) ====================
  const descentT = smoothstep(progress / 0.28)
  const crossfadeT = smoothstep((progress - 0.14) / 0.14)
  const aerialScale = 1.0 + descentT * 0.38
  const aerialOpacity = 1 - crossfadeT

  // Cloud wisps part outward (left/right/down) during the descent
  const cloudWindow = clamp01((progress - 0.03) / 0.26)
  const cloudOpacity = Math.sin(cloudWindow * Math.PI) * 0.72
  const cloudSpread = smoothstep(cloudWindow)
  const bloomOpacity = Math.sin(clamp01((progress - 0.1) / 0.18) * Math.PI) * 0.22

  // Hero opening typography cross-fades cleanly into compact glass chapter card
  const heroOverlayOpacity = 1 - smoothstep((progress - 0.12) / 0.1)
  const chapterCardOpacity = smoothstep((progress - 0.18) / 0.1)
  const dockOpacity = smoothstep((progress - 0.22) / 0.1)
  const hudOpacity = smoothstep((progress - 0.26) / 0.08)

  // ==================== AMBULANCE CURVE & CAMERA MOTION (0.26 -> 1.00) ====================
  // Starts cleanly east of Kurla (t = 0.28 on KJ curve) so sprite NEVER overlaps Kurla label
  const KJ_START_T = 0.28
  let ambPt: Pt = quadPoint(CURVES.KJ, KJ_START_T)
  let ambTangent: Pt = quadTangent(CURVES.KJ, KJ_START_T)
  let wakeKJ = 0 // 0..1 progress along KJ curve from KJ_START_T to 1
  let wakeJC = 0 // 0..1 progress along JC curve

  if (progress >= 0.26 && progress < 0.56) {
    const t = smoothstep((progress - 0.26) / 0.3)
    const kt = lerp(KJ_START_T, 1, t)
    ambPt = quadPoint(CURVES.KJ, kt)
    ambTangent = quadTangent(CURVES.KJ, kt)
    wakeKJ = t
  } else if (progress >= 0.56 && progress < 0.8) {
    // Dramatic pause at Kurla Jct during FLOODED · 17:04 burst
    ambPt = MAP_NODES.J
    const pivotT = smoothstep((progress - 0.72) / 0.08)
    const tKJ = quadTangent(CURVES.KJ, 1)
    const tJC = quadTangent(CURVES.JC, 0)
    ambTangent = {
      x: lerp(tKJ.x, tJC.x, pivotT),
      y: lerp(tKJ.y, tJC.y, pivotT),
    }
    wakeKJ = 1
  } else if (progress >= 0.8) {
    const t = smoothstep((progress - 0.8) / 0.17)
    ambPt = quadPoint(CURVES.JC, t)
    ambTangent = quadTangent(CURVES.JC, t)
    wakeKJ = 1
    wakeJC = t
  }

  const ambAngle = (Math.atan2(ambTangent.y, ambTangent.x) * 180) / Math.PI
  const ambSprite = ambulanceSpriteForTangent(ambTangent.x, ambTangent.y)

  // Live camera pan / micro-zoom synced to ambulance & flood burst
  const mapSettleScale = lerp(1.12, 1.0, crossfadeT)
  let camScale = mapSettleScale
  let camPanX = 0
  let camPanY = 0
  if (progress >= 0.28 && progress < 0.56) {
    const t = smoothstep((progress - 0.28) / 0.28)
    camScale = lerp(1.0, 1.06, t)
    camPanX = lerp(0, 1.8, t)
    camPanY = lerp(0, -0.8, t)
  } else if (progress >= 0.56 && progress < 0.8) {
    const t = smoothstep((progress - 0.56) / 0.14)
    camScale = lerp(1.06, 1.09, t)
    camPanX = lerp(1.8, -1.6, t)
    camPanY = lerp(-0.8, -1.2, t)
  } else if (progress >= 0.8) {
    const t = smoothstep((progress - 0.8) / 0.18)
    camScale = lerp(1.09, 1.02, t)
    camPanX = lerp(-1.6, -2.4, t)
    camPanY = lerp(-1.2, -2.2, t)
  }

  const showFlood = ill.stage !== 'accepted'
  const showC = ill.stage === 'diverted'
  const showEndingCard = progress >= 0.84
  const bPinLabel =
    ill.stage === 'diverted'
      ? 'B · declined'
      : ill.stage === 'reconfirm'
        ? 'B · reconfirm (−5m)'
        : 'B · Sion · 10–13m'
  const floodMid = quadPoint(CURVES.JB, 0.5)
  const floodRipple1 = quadPoint(CURVES.JB, 0.36)
  const floodRipple2 = quadPoint(CURVES.JB, 0.62)

  // Normalized wake length along KJ (gap 0..KJ_START_T, glowing trail from KJ_START_T -> ambulance)
  const kjWakeDash = `0 ${KJ_START_T * 100} ${(1 - KJ_START_T) * 100 * wakeKJ} 200`
  const jcWakeDash = `${100 * wakeJC} 200`

  return (
    <div className="ia-home aw-hs-root">
      <style>{`
        .aw-hs-root {
          overflow-x: clip;
        }
        .aw-hs-nav {
          position: sticky;
          top: 0;
          z-index: 50;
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

        /* ==================== DESKTOP FULL-BLEED CINEMATIC STAGE ==================== */
        .aw-hs-story {
          position: relative;
          height: 440vh;
          z-index: 1;
          border-bottom: 1px solid var(--border);
          background: #eef0ea;
        }
        .aw-hs-sticky {
          position: sticky;
          top: 49px;
          height: calc(100vh - 49px);
          min-height: 540px;
          overflow: hidden;
          background: #f5f5f0;
        }

        /* Layer 1: Full-bleed inland daylight aerial Mumbai photo */
        .aw-hs-aerial-layer {
          position: absolute;
          inset: 0;
          pointer-events: none;
          will-change: transform, opacity;
          transform-origin: center 52%;
          z-index: 2;
        }
        .aw-hs-aerial-layer img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 46%;
          filter: none;
          display: block;
        }
        .aw-hs-aerial-scrim {
          position: absolute;
          inset: 0;
          background:
            linear-gradient(96deg, rgba(250, 250, 246, 0.82), rgba(250, 250, 246, 0.46) 42%, transparent 72%),
            linear-gradient(180deg, rgba(250, 250, 246, 0.38), transparent 32%);
        }

        /* Layer 2: Real alpha cloud cutouts parting outward */
        .aw-hs-clouds {
          position: absolute;
          inset: 0;
          pointer-events: none;
          z-index: 6;
          overflow: hidden;
        }
        .aw-hs-cloud-img {
          position: absolute;
          pointer-events: none;
          user-select: none;
          will-change: transform, opacity;
          object-fit: contain;
        }
        .aw-hs-cloud-left {
          width: 62vw;
          max-width: 980px;
          top: -2%;
          left: -14%;
        }
        .aw-hs-cloud-right {
          width: 60vw;
          max-width: 960px;
          top: 4%;
          right: -14%;
        }
        .aw-hs-cloud-wisp {
          width: 78vw;
          max-width: 1220px;
          bottom: -14%;
          left: 11%;
        }
        .aw-hs-bloom {
          position: absolute;
          inset: 0;
          background: #fafaf6;
          pointer-events: none;
          z-index: 7;
        }

        /* Layer 3: Vivid Ivory Mumbai Corridor Relief Map + locked SVG camera */
        .aw-hs-map-stage {
          position: absolute;
          inset: 0;
          overflow: hidden;
          background: #e9ece4;
          z-index: 3;
          will-change: opacity;
        }
        .aw-hs-camera {
          position: absolute;
          inset: 0;
          transform-origin: center center;
          will-change: transform;
        }
        .aw-hs-photo {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          filter: none;
          display: block;
        }
        .aw-hs-map-scrim {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse 85% 80% at 55% 48%, rgba(255, 255, 255, 0.04) 0%, rgba(235, 239, 232, 0.28) 100%),
            linear-gradient(125deg, rgba(245, 245, 240, 0.34) 0%, rgba(245, 245, 240, 0.04) 48%, rgba(245, 245, 240, 0.16) 100%);
          pointer-events: none;
        }
        .aw-hs-map-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
        }

        /* Movie-grade SVG animations (disabled under prefers-reduced-motion) */
        .aw-hs-route-flow {
          animation: aw-hs-dash 1.6s linear infinite;
        }
        .aw-hs-beacon-red {
          animation: aw-hs-flash-red 0.72s steps(2, end) infinite;
        }
        .aw-hs-beacon-blue {
          animation: aw-hs-flash-blue 0.72s steps(2, end) infinite;
        }
        .aw-hs-water-ripple {
          transform-box: fill-box;
          transform-origin: center;
          animation: aw-hs-ripple 2.1s ease-out infinite;
        }
        .aw-hs-water-ripple-delay {
          animation-delay: 0.7s;
        }
        .aw-hs-water-ripple-delay2 {
          animation-delay: 1.4s;
        }
        .aw-hs-flood-pulse {
          animation: aw-hs-flood-fade 1.8s ease-in-out infinite;
        }
        .aw-hs-pulse-ring {
          transform-box: fill-box;
          transform-origin: center;
          animation: aw-hs-ring 2.2s ease-out infinite;
        }
        @keyframes aw-hs-dash {
          from { stroke-dashoffset: 36; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes aw-hs-flash-red {
          0%, 49% { opacity: 0.92; }
          50%, 100% { opacity: 0.12; }
        }
        @keyframes aw-hs-flash-blue {
          0%, 49% { opacity: 0.12; }
          50%, 100% { opacity: 0.92; }
        }
        @keyframes aw-hs-ripple {
          0% { transform: scale(0.35); opacity: 0.78; }
          100% { transform: scale(2.15); opacity: 0; }
        }
        @keyframes aw-hs-flood-fade {
          0%, 100% { opacity: 0.95; }
          50% { opacity: 0.72; }
        }
        @keyframes aw-hs-ring {
          0% { opacity: 0.85; transform: scale(0.95); }
          70% { opacity: 0.14; transform: scale(1.24); }
          100% { opacity: 0; transform: scale(1.28); }
        }

        /* ==================== OVERLAY CHROME ==================== */
        .aw-hs-overlay {
          position: relative;
          z-index: 12;
          height: 100%;
          padding: 26px 34px 20px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          pointer-events: none;
        }
        .aw-hs-top-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 18px;
          position: relative;
        }
        .aw-hs-top-left {
          position: relative;
          flex: 1 1 auto;
          min-width: 0;
          max-width: 560px;
        }

        /* Light-first editorial opening hero copy over inland Mumbai */
        .aw-hs-hero-overlay {
          display: flex;
          flex-direction: column;
          gap: 14px;
          max-width: 560px;
          padding-top: clamp(18px, 6vh, 64px);
          transition: opacity 180ms ease;
          will-change: opacity, transform;
        }
        .aw-hs-hero-kicker {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.12em;
          color: #123B3A;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .aw-hs-hero-kicker-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #237B57;
          box-shadow: 0 0 0 3px rgba(35, 123, 87, 0.2);
          flex-shrink: 0;
        }
        .aw-hs-hero-overlay h1 {
          font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
          font-size: clamp(38px, 4.4vw, 60px);
          line-height: 1.05;
          letter-spacing: -0.022em;
          color: #123B3A;
        }
        .aw-hs-hero-lead {
          font-size: clamp(16px, 1.35vw, 19px);
          line-height: 1.48;
          color: #243835;
          max-width: 46ch;
        }
        .aw-hs-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          margin-top: 4px;
        }
        .aw-hs-btn-hero-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 10px 16px;
          border-radius: 8px;
          border: 1px solid rgba(18, 59, 58, 0.28);
          background: rgba(255, 255, 255, 0.86);
          backdrop-filter: blur(8px);
          color: #123B3A;
          font-size: 14px;
          font-weight: 600;
          white-space: nowrap;
          transition: background-color 150ms ease, border-color 150ms ease;
        }
        .aw-hs-btn-hero-secondary:hover {
          background: #ffffff;
          border-color: #123B3A;
        }
        .aw-hs-btn-play {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 10px 15px;
          border-radius: 999px;
          border: 1px solid rgba(18, 59, 58, 0.34);
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(8px);
          color: #123B3A;
          font-size: 13.5px;
          font-weight: 650;
          white-space: nowrap;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(18, 59, 58, 0.12);
          transition: background-color 150ms ease, transform 150ms ease, border-color 150ms ease, color 150ms ease;
        }
        .aw-hs-btn-play:hover {
          background: #123B3A;
          border-color: #123B3A;
          color: #ffffff;
          transform: translateY(-1px);
        }
        .aw-hs-btn-play.is-playing {
          background: #cf483d;
          border-color: #cf483d;
          color: #ffffff;
        }
        .aw-hs-btn-play-compact {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-height: 28px;
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--forest);
          background: rgba(255, 255, 255, 0.94);
          color: var(--forest);
          font-size: 11.5px;
          font-weight: 700;
          white-space: nowrap;
          cursor: pointer;
          transition: background-color 150ms ease, color 150ms ease;
        }
        .aw-hs-btn-play-compact:hover {
          background: var(--forest);
          color: #ffffff;
        }
        .aw-hs-btn-play-compact.is-playing {
          background: #cf483d;
          border-color: #cf483d;
          color: #ffffff;
        }
        .aw-hs-proof-strip {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
          padding-top: 14px;
          margin-top: 6px;
          border-top: 1px solid rgba(18, 59, 58, 0.2);
          max-width: 490px;
        }
        .aw-hs-proof-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .aw-hs-proof-item strong {
          font-size: 13.5px;
          font-weight: 750;
          color: #123B3A;
        }
        .aw-hs-proof-item span {
          font-size: 11.5px;
          color: #243835;
        }

        /* Compact glass chapter card (replaces hero copy once scrolled past 0.20) */
        .aw-hs-copy {
          position: absolute;
          top: 0;
          left: 0;
          max-width: 285px;
          background: rgba(255, 255, 255, 0.94);
          backdrop-filter: blur(10px);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 11px 13px;
          box-shadow: 0 10px 28px rgba(18, 59, 58, 0.11);
          display: flex;
          flex-direction: column;
          gap: 5px;
          will-change: opacity, transform;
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
        .aw-hs-copy h2 {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: clamp(18px, 1.75vw, 22px);
          line-height: 1.2;
          color: var(--forest);
        }
        .aw-hs-copy p {
          font-size: 12.5px;
          line-height: 1.44;
          color: #2c403d;
        }

        /* Live compact HUD pill floating quietly at top-center */
        .aw-hs-hud-pill {
          position: absolute;
          top: 2px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 14;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(18, 59, 58, 0.9);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.22);
          color: #ffffff;
          font-size: 12px;
          font-weight: 650;
          letter-spacing: 0.01em;
          white-space: nowrap;
          box-shadow: 0 8px 24px rgba(18, 59, 58, 0.22);
          pointer-events: none;
          will-change: opacity;
        }
        .aw-hs-hud-pill.is-bad {
          background: rgba(178, 49, 39, 0.94);
          border-color: rgba(255, 220, 215, 0.45);
        }
        .aw-hs-hud-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #34d399;
          flex-shrink: 0;
        }
        .aw-hs-hud-pill.is-bad .aw-hs-hud-dot {
          background: #fde68a;
        }

        /* Sleek Chapter Stepper */
        .aw-hs-stepper-wrap {
          pointer-events: auto;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 8px;
          flex-shrink: 0;
        }
        .aw-hs-stepper {
          display: flex;
          flex-direction: column;
          gap: 4px;
          background: rgba(255, 255, 255, 0.92);
          backdrop-filter: blur(10px);
          border: 1px solid var(--border);
          border-radius: 11px;
          padding: 8px 10px;
          box-shadow: 0 8px 24px rgba(18, 59, 58, 0.1);
        }
        .aw-hs-step-btn {
          border: 0;
          background: transparent;
          min-height: 24px;
          padding: 2px 8px;
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 11.5px;
          font-weight: 600;
          letter-spacing: 0.06em;
          color: var(--muted);
          border-radius: 6px;
          text-align: left;
          cursor: pointer;
        }
        .aw-hs-step-btn:hover:not(.is-active) {
          background: rgba(18, 59, 58, 0.06);
          color: var(--forest);
        }
        .aw-hs-step-btn.is-active {
          color: var(--forest);
          font-weight: 750;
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
        .aw-hs-scroll-cue {
          position: absolute;
          left: 50%;
          bottom: 22px;
          transform: translateX(-50%);
          z-index: 12;
          padding: 6px 14px;
          border-radius: 999px;
          background: rgba(250, 250, 246, 0.9);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(18, 59, 58, 0.2);
          color: #123B3A;
          font-size: 11.5px;
          font-weight: 650;
          letter-spacing: 0.06em;
          pointer-events: none;
          white-space: nowrap;
          box-shadow: 0 4px 16px rgba(18, 59, 58, 0.1);
        }

        /* Bottom WindowBar dock + Ending Card */
        .aw-hs-bottom {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
        }
        .aw-hs-window-dock {
          width: min(800px, 100%);
          will-change: opacity, transform;
        }
        .aw-hs-ending-card {
          pointer-events: auto;
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(10px);
          border: 1px solid var(--forest);
          border-radius: 12px;
          padding: 14px 16px;
          max-width: 340px;
          box-shadow: 0 12px 30px rgba(18, 59, 58, 0.16);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .aw-hs-ending-card small {
          color: var(--muted);
          font-size: 12px;
        }

        /* ==================== MOBILE / REDUCED-MOTION FALLBACK ==================== */
        .aw-hs-mobile-hero {
          display: none;
          position: relative;
          overflow: hidden;
          border-bottom: 1px solid var(--border);
          background: #f5f5f0;
          padding: 36px 18px 28px;
        }
        .aw-hs-mobile-hero-bg {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .aw-hs-mobile-hero-bg img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 46%;
          filter: none;
          display: block;
        }
        .aw-hs-mobile-hero-bg::after {
          content: '';
          position: absolute;
          inset: 0;
          background:
            linear-gradient(160deg, rgba(250, 250, 246, 0.88) 0%, rgba(250, 250, 246, 0.72) 55%, rgba(250, 250, 246, 0.56) 100%);
        }
        .aw-hs-mobile-hero-inner {
          position: relative;
          z-index: 2;
          max-width: 720px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .aw-hs-mobile-hero h1 {
          font-family: Georgia, 'Iowan Old Style', 'Times New Roman', serif;
          font-size: clamp(28px, 6.2vw, 42px);
          line-height: 1.08;
          color: #123B3A;
          letter-spacing: -0.02em;
        }
        .aw-hs-mobile-hero p {
          font-size: 14.5px;
          line-height: 1.48;
          color: #243835;
          max-width: 48ch;
        }
        .aw-hs-mobile-map-card {
          margin-top: 8px;
          border-radius: 12px;
          overflow: hidden;
          border: 1px solid rgba(18, 59, 58, 0.16);
          background: #eef0ea;
          box-shadow: 0 12px 28px rgba(18, 59, 58, 0.12);
        }
        .aw-hs-mobile-map-frame {
          position: relative;
          height: clamp(190px, 44vw, 270px);
          overflow: hidden;
        }
        .aw-hs-mobile-map-frame img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          filter: none;
          display: block;
        }
        .aw-hs-mobile-map-frame svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
        }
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

        @media (max-width: 1120px) {
          .aw-hs-hud-pill {
            top: auto;
            bottom: 92px;
            left: auto;
            right: 24px;
            transform: none;
          }
        }
        @media (max-width: 820px), (prefers-reduced-motion: reduce) {
          .aw-hs-story {
            display: none;
          }
          .aw-hs-mobile-hero {
            display: block;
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
        }
        @media (prefers-reduced-motion: reduce) {
          .aw-hs-route-flow,
          .aw-hs-beacon-red,
          .aw-hs-beacon-blue,
          .aw-hs-water-ripple,
          .aw-hs-flood-pulse,
          .aw-hs-pulse-ring {
            animation: none !important;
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
          .aw-hs-mobile-hero .aw-hs-actions a {
            flex: 1 1 auto;
            text-align: center;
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

      {/* ==================== DESKTOP CINEMATIC HERO + ZOOM-DESCENT + AMBULANCE SCENE ==================== */}
      <section
        id="story"
        ref={storyRef}
        className="aw-hs-story"
        aria-label="Aerial Mumbai zoom-descent and corridor story"
      >
        <div className="aw-hs-sticky">
          {/* Layer 1: Full-bleed inland daylight aerial Mumbai hero photo */}
          <div
            className="aw-hs-aerial-layer"
            style={{
              opacity: aerialOpacity,
              transform: `scale(${aerialScale.toFixed(4)})`,
            }}
            aria-hidden={aerialOpacity < 0.05}
          >
            <img src="/assets/hero-aerial-v2.webp" alt="Aerial view of inland Mumbai corridor with expressway, monorail, and creek" />
            <div className="aw-hs-aerial-scrim" />
          </div>

          {/* Layer 2: Real alpha cloud cutouts parting outward */}
          {cloudOpacity > 0.01 && !reducedMotion && (
            <div className="aw-hs-clouds" aria-hidden="true" style={{ opacity: cloudOpacity }}>
              <img
                src="/assets/cloud-left.webp"
                alt=""
                className="aw-hs-cloud-img aw-hs-cloud-left"
                style={{ transform: `translate3d(${(-cloudSpread * 42).toFixed(2)}%, ${(-cloudSpread * 6).toFixed(2)}%, 0) scale(${(1 + cloudSpread * 0.14).toFixed(3)})` }}
              />
              <img
                src="/assets/cloud-right.webp"
                alt=""
                className="aw-hs-cloud-img aw-hs-cloud-right"
                style={{ transform: `translate3d(${(cloudSpread * 42).toFixed(2)}%, ${(-cloudSpread * 4).toFixed(2)}%, 0) scale(${(1 + cloudSpread * 0.14).toFixed(3)})` }}
              />
              <img
                src="/assets/cloud-wisp.webp"
                alt=""
                className="aw-hs-cloud-img aw-hs-cloud-wisp"
                style={{ transform: `translate3d(0, ${(cloudSpread * 38).toFixed(2)}%, 0) scale(${(1 + cloudSpread * 0.08).toFixed(3)})` }}
              />
            </div>
          )}
          {bloomOpacity > 0.005 && (
            <div className="aw-hs-bloom" aria-hidden="true" style={{ opacity: bloomOpacity }} />
          )}

          {/* Layer 3: Vivid Ivory Mumbai Corridor Relief Map + Camera-Locked SVG */}
          <div
            className="aw-hs-map-stage"
            style={{ opacity: crossfadeT }}
            aria-hidden={crossfadeT < 0.05}
          >
            <div
              className="aw-hs-camera"
              style={{
                transform: `translate3d(${camPanX.toFixed(2)}%, ${camPanY.toFixed(2)}%, 0) scale(${camScale.toFixed(4)})`,
              }}
            >
              <img
                src="/assets/mumbai-ivory-map-v2.webp"
                alt="Architectural ivory relief map of Mumbai corridor"
                className="aw-hs-photo"
              />
              <div className="aw-hs-map-scrim" />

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
                    <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#123B3A" floodOpacity="0.2" />
                  </filter>
                  <filter id="aw-hs-wake-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <radialGradient id="aw-hs-beacon-red-grad">
                    <stop offset="0%" stopColor="#FF3B30" stopOpacity="0.95" />
                    <stop offset="45%" stopColor="#FF453A" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="#FF3B30" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="aw-hs-beacon-blue-grad">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.95" />
                    <stop offset="45%" stopColor="#0EA5E9" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="aw-hs-headlight-grad" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.68" />
                    <stop offset="45%" stopColor="#FDE68A" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#FFFBEB" stopOpacity="0" />
                  </linearGradient>
                  <radialGradient id="aw-hs-ground-shadow">
                    <stop offset="0%" stopColor="#0D2827" stopOpacity="0.34" />
                    <stop offset="65%" stopColor="#0D2827" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#0D2827" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Base corridor network (curved) */}
                <path
                  d={quadD(CURVES.KJ)}
                  fill="none"
                  stroke="#879C95"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <path
                  d={quadD(CURVES.JB)}
                  fill="none"
                  stroke="#879C95"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <path
                  d={JLB_PATH}
                  fill="none"
                  stroke="#A0B1AB"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d={quadD(CURVES.JC)}
                  fill="none"
                  stroke="#879C95"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <path
                  d={quadD(CURVES.KA)}
                  fill="none"
                  stroke="#B3C0BB"
                  strokeWidth="3.5"
                  strokeDasharray="6 6"
                />
                <path
                  d={quadD(CURVES.JA)}
                  fill="none"
                  stroke="#B3C0BB"
                  strokeWidth="3.5"
                  strokeDasharray="6 6"
                />

                {/* Active green planned corridor */}
                <path
                  d={showC ? `${quadD(CURVES.KJ)} Q${CURVES.JC.p1.x} ${CURVES.JC.p1.y} ${MAP_NODES.C.x} ${MAP_NODES.C.y}` : `${quadD(CURVES.KJ)} Q${CURVES.JB.p1.x} ${CURVES.JB.p1.y} ${MAP_NODES.B.x} ${MAP_NODES.B.y}`}
                  fill="none"
                  stroke={ill.stage === 'reconfirm' ? '#B7791F' : '#237B57'}
                  strokeWidth="9.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={ill.stage === 'reconfirm' ? 0.38 : 0.88}
                />
                {ill.stage !== 'reconfirm' && (
                  <path
                    d={showC ? `${quadD(CURVES.KJ)} Q${CURVES.JC.p1.x} ${CURVES.JC.p1.y} ${MAP_NODES.C.x} ${MAP_NODES.C.y}` : `${quadD(CURVES.KJ)} Q${CURVES.JB.p1.x} ${CURVES.JB.p1.y} ${MAP_NODES.B.x} ${MAP_NODES.B.y}`}
                    fill="none"
                    stroke="#D9F9EC"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray="10 26"
                    className="aw-hs-route-flow"
                  />
                )}

                {/* Backup slate dashed route to C when B is targeted */}
                {!showC && (
                  <path
                    d={quadD(CURVES.JC)}
                    fill="none"
                    stroke="#5B7085"
                    strokeWidth="5.5"
                    strokeDasharray="11 9"
                    strokeLinecap="round"
                    opacity="0.88"
                  />
                )}

                {/* Subtle glowing emerald wake trail drawn behind the ambulance */}
                {wakeKJ > 0.01 && (
                  <path
                    d={quadD(CURVES.KJ)}
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={kjWakeDash}
                    strokeDashoffset={0}
                    filter="url(#aw-hs-wake-glow)"
                    opacity="0.92"
                  />
                )}
                {wakeJC > 0.01 && (
                  <path
                    d={quadD(CURVES.JC)}
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="7"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={jcWakeDash}
                    filter="url(#aw-hs-wake-glow)"
                    opacity="0.95"
                  />
                )}

                {/* Flood closure red-hatched band + flood-wash texture + animated concentric water ripples on J -> B */}
                {showFlood && (
                  <g className="aw-hs-flood-pulse">
                    <image
                      href="/assets/flood-wash.webp"
                      x={floodMid.x - 145}
                      y={floodMid.y - 68}
                      width="290"
                      height="136"
                      preserveAspectRatio="xMidYMid meet"
                      opacity="0.52"
                    />
                    <path
                      d={quadD(CURVES.JB)}
                      fill="none"
                      stroke="url(#aw-hs-story-flood-hatch)"
                      strokeWidth="28"
                      opacity="0.46"
                      strokeLinecap="round"
                    />
                    <path
                      d={quadD(CURVES.JB)}
                      fill="none"
                      stroke="#CF483D"
                      strokeWidth="7"
                      strokeDasharray="12 8"
                      strokeLinecap="round"
                    />
                    {/* Concentric animated water ripple rings */}
                    <g transform={`translate(${floodRipple1.x} ${floodRipple1.y})`}>
                      <circle r="22" fill="none" stroke="#38BDF8" strokeWidth="2.8" className="aw-hs-water-ripple" />
                      <circle r="22" fill="none" stroke="#0284C7" strokeWidth="2.2" className="aw-hs-water-ripple aw-hs-water-ripple-delay" />
                    </g>
                    <g transform={`translate(${floodMid.x} ${floodMid.y})`}>
                      <circle r="28" fill="none" stroke="#38BDF8" strokeWidth="3.2" className="aw-hs-water-ripple" />
                      <circle r="28" fill="none" stroke="#0EA5E9" strokeWidth="2.4" className="aw-hs-water-ripple aw-hs-water-ripple-delay" />
                      <circle r="28" fill="none" stroke="#CF483D" strokeWidth="2" className="aw-hs-water-ripple aw-hs-water-ripple-delay2" />
                    </g>
                    <g transform={`translate(${floodRipple2.x} ${floodRipple2.y})`}>
                      <circle r="20" fill="none" stroke="#38BDF8" strokeWidth="2.5" className="aw-hs-water-ripple aw-hs-water-ripple-delay" />
                    </g>

                    {/* Pulsing FLOODED · 17:04 badge */}
                    <g transform={`translate(${floodMid.x} ${floodMid.y - 38})`} filter="url(#aw-hs-story-pin-shadow)">
                      <rect x="-80" y="-17" width="160" height="34" rx="8" fill="#CF483D" />
                      <text
                        y="5"
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="750"
                        fill="#FFFFFF"
                        letterSpacing="0.045em"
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
                    x="-10"
                    y="46"
                    textAnchor="middle"
                    fontSize="16"
                    fontWeight="700"
                    fill="#1D2D2B"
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
                    fill="#1D2D2B"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {MAP_NODES.J.label}
                  </text>
                </g>
                <g transform={`translate(${MAP_NODES.L.x} ${MAP_NODES.L.y})`}>
                  <circle r="10" fill="#FFFFFF" stroke="#455A56" strokeWidth="3.5" />
                  <text
                    x="-16"
                    y="-22"
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="700"
                    fill="#344B48"
                    stroke="#F5F5F0"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    {MAP_NODES.L.label}
                  </text>
                </g>

                {/* Facility A · BKC */}
                <g transform={`translate(${MAP_NODES.A.x} ${MAP_NODES.A.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  <image
                    href="/assets/hosp-a.webp"
                    x="-40"
                    y="-48"
                    width="80"
                    height="68"
                    preserveAspectRatio="xMidYMid meet"
                    opacity="0.88"
                  />
                  <circle r="20" fill="#FFFFFF" stroke="#CF483D" strokeWidth="5" />
                  <text y="6" textAnchor="middle" fontSize="16" fontWeight="700" fill="#263331">
                    A
                  </text>
                  <g transform="translate(0 -66)">
                    <rect x="-82" y="-16" width="164" height="32" rx="16" fill="#FFFFFF" stroke="#E8B5B0" strokeWidth="2" />
                    <text y="5" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#CF483D">
                      A · BKC · no slot
                    </text>
                  </g>
                </g>

                {/* Facility B · Sion */}
                <g transform={`translate(${MAP_NODES.B.x} ${MAP_NODES.B.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  <image
                    href="/assets/hosp-b.webp"
                    x="-42"
                    y="-50"
                    width="84"
                    height="72"
                    preserveAspectRatio="xMidYMid meet"
                    opacity="0.9"
                  />
                  {!showC && (
                    <circle
                      r="32"
                      fill="none"
                      stroke={showFlood ? '#CF483D' : '#237B57'}
                      strokeWidth="3"
                      className="aw-hs-pulse-ring"
                    />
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
                  <g transform="translate(18 -68)">
                    <rect
                      x="-80"
                      y="-16"
                      width="160"
                      height="32"
                      rx="16"
                      fill="#FFFFFF"
                      stroke={showFlood ? '#E8B5B0' : '#B9D6C9'}
                      strokeWidth="2"
                    />
                    <text
                      y="5"
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="700"
                      fill={showFlood ? '#CF483D' : '#123B3A'}
                    >
                      {bPinLabel}
                    </text>
                  </g>
                </g>

                {/* Facility C · Chembur */}
                <g transform={`translate(${MAP_NODES.C.x} ${MAP_NODES.C.y})`} filter="url(#aw-hs-story-pin-shadow)">
                  <image
                    href="/assets/hosp-c.webp"
                    x="-42"
                    y="-50"
                    width="84"
                    height="72"
                    preserveAspectRatio="xMidYMid meet"
                    opacity="0.9"
                  />
                  {showC && (
                    <circle r="32" fill="none" stroke="#237B57" strokeWidth="3" className="aw-hs-pulse-ring" />
                  )}
                  <circle
                    r="22"
                    fill={showC ? '#123B3A' : '#FFFFFF'}
                    stroke={showC ? '#237B57' : '#5B7085'}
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
                  <g transform="translate(0 52)">
                    <rect
                      x="-92"
                      y="-16"
                      width="184"
                      height="32"
                      rx="16"
                      fill="#FFFFFF"
                      stroke={showC ? '#237B57' : '#CBD5DC'}
                      strokeWidth="2"
                    />
                    <text
                      y="5"
                      textAnchor="middle"
                      fontSize="13.5"
                      fontWeight="700"
                      fill={showC ? '#237B57' : '#405366'}
                    >
                      {showC ? 'C · Chembur · +7m' : 'C · Chembur · 14–17m'}
                    </text>
                  </g>
                </g>

                {/* Movie-grade Ambulance Sprite: shadow, headlight beam, heading-matched 4-dir iso sprite, alternating beacons */}
                <g transform={`translate(${ambPt.x.toFixed(1)} ${ambPt.y.toFixed(1)})`}>
                  {/* Soft directional headlight beam cone ahead along travel tangent */}
                  <g transform={`rotate(${ambAngle.toFixed(1)})`}>
                    <polygon
                      points="18,-6 108,-32 108,32 18,6"
                      fill="url(#aw-hs-headlight-grad)"
                    />
                  </g>

                  {/* Dynamic ground contact shadow */}
                  <ellipse cx="0" cy="14" rx="34" ry="12" fill="url(#aw-hs-ground-shadow)" />

                  {/* Heading-matched 4-direction isometric ambulance sprite (never mirrored) */}
                  <image
                    href={ambSprite}
                    x="-46"
                    y="-52"
                    width="92"
                    height="76"
                    preserveAspectRatio="xMidYMid meet"
                  />

                  {/* Alternating crimson & ice-blue emergency roof-bar beacon glow */}
                  <circle
                    cx="-8"
                    cy="-32"
                    r="20"
                    fill="url(#aw-hs-beacon-red-grad)"
                    className="aw-hs-beacon-red"
                  />
                  <circle
                    cx="9"
                    cy="-30"
                    r="20"
                    fill="url(#aw-hs-beacon-blue-grad)"
                    className="aw-hs-beacon-blue"
                  />
                </g>
              </svg>
            </div>
          </div>

          {/* ==================== OVERLAY CHROME ==================== */}
          <div className="aw-hs-overlay">
            <div className="aw-hs-top-row">
              <div className="aw-hs-top-left">
                {/* Opening full-bleed aerial Mumbai hero headline & actions */}
                <div
                  className="aw-hs-hero-overlay"
                  style={{
                    opacity: heroOverlayOpacity,
                    transform: `translate3d(0, ${(-smoothstep(progress / 0.2) * 26).toFixed(1)}px, 0)`,
                    pointerEvents: heroOverlayOpacity > 0.15 ? 'auto' : 'none',
                  }}
                >
                  <span className="aw-hs-hero-kicker">
                    <span className="aw-hs-hero-kicker-dot" aria-hidden="true" />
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
                    <a className="aw-hs-btn-hero-secondary" href="#seats">
                      Choose a workspace
                    </a>
                    <button
                      type="button"
                      className={'aw-hs-btn-play' + (isPlaying ? ' is-playing' : '')}
                      onClick={startOrTogglePlayback}
                      aria-label={isPlaying ? 'Pause 12-second scene' : 'Watch 12-second scene'}
                    >
                      {isPlaying ? '❚❚ Pause' : '▶ Watch 12s scene'}
                    </button>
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

                {/* Compact glass chapter card (cross-fades in past 0.20) */}
                <div
                  className="aw-hs-copy"
                  style={{
                    opacity: chapterCardOpacity,
                    transform: `translate3d(0, ${((1 - chapterCardOpacity) * 14).toFixed(1)}px, 0)`,
                    pointerEvents: chapterCardOpacity > 0.2 ? 'auto' : 'none',
                  }}
                >
                  <span className="aw-hs-kicker">
                    <span>{activeChapter.kicker}</span>
                    <span className="ia-chip ia-chip-neutral" style={{ fontSize: 10.5 }}>
                      {ill.phaseLabel}
                    </span>
                  </span>
                  <h2>{activeChapter.title}</h2>
                  <p>{activeChapter.body}</p>
                </div>
              </div>

              {/* Live compact HUD pill during the ambulance scene */}
              <div
                className={'aw-hs-hud-pill' + (ill.tone === 'bad' ? ' is-bad' : '')}
                style={{ opacity: hudOpacity }}
                aria-live="polite"
              >
                <span className="aw-hs-hud-dot" aria-hidden="true" />
                <span>{ill.hudText}</span>
              </div>

              {/* Sleek chapter stepper + compact Play/Pause */}
              <div className="aw-hs-stepper-wrap">
                <div className="aw-hs-stepper" role="navigation" aria-label="Story chapters">
                  {CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={'aw-hs-step-btn' + (activeChapter.id === ch.id ? ' is-active' : '')}
                      onClick={() => jumpToChapter(ch)}
                    >
                      <span className="aw-hs-step-dot" aria-hidden="true" />
                      <span>{ch.label}</span>
                    </button>
                  ))}
                </div>
                {chapterCardOpacity > 0.35 && (
                  <button
                    type="button"
                    className={'aw-hs-btn-play-compact' + (isPlaying ? ' is-playing' : '')}
                    onClick={startOrTogglePlayback}
                  >
                    {isPlaying ? '❚❚ Pause' : progress >= 0.96 ? '↻ Replay 12s' : '▶ Watch 12s scene'}
                  </button>
                )}
              </div>
            </div>

            {/* Bottom docked WindowBar & ending card */}
            <div className="aw-hs-bottom">
              <div
                className="aw-hs-window-dock"
                style={{
                  opacity: dockOpacity,
                  transform: `translate3d(0, ${((1 - dockOpacity) * 18).toFixed(1)}px, 0)`,
                  pointerEvents: dockOpacity > 0.2 ? 'auto' : 'none',
                }}
              >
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

          {/* Gentle scroll cue visible only on opening aerial view */}
          {heroOverlayOpacity > 0.3 && !isPlaying && (
            <div className="aw-hs-scroll-cue" style={{ opacity: heroOverlayOpacity }}>
              SCROLL TO DESCEND ↓
            </div>
          )}
        </div>
      </section>

      {/* ==================== RESPONSIVE / REDUCED-MOTION STATIC HERO ==================== */}
      <section className="aw-hs-mobile-hero" aria-label="Arrival Window Mumbai overview">
        <div className="aw-hs-mobile-hero-bg" aria-hidden="true">
          <img src="/assets/hero-aerial-v2.webp" alt="" />
        </div>
        <div className="aw-hs-mobile-hero-inner">
          <span className="aw-hs-hero-kicker">
            <span className="aw-hs-hero-kicker-dot" aria-hidden="true" />
            <span>SYNTHETIC DEMO · MUMBAI CORRIDOR</span>
          </span>
          <h1>The right hospital. Ready when you arrive.</h1>
          <p>
            Emergency coordination that connects clinical needs, hospital readiness and changing roads.
          </p>
          <div className="aw-hs-actions">
            <a className="ia-btn-primary" href="?role=dispatch&director=1&split=1">
              Run the 75-second demo
            </a>
            <a className="aw-hs-btn-hero-secondary" href="#seats">
              Choose a workspace
            </a>
          </div>
          <div className="aw-hs-mobile-map-card">
            <div className="aw-hs-mobile-map-frame">
              <img src="/assets/mumbai-ivory-map-v2.webp" alt="Ivory relief map of Mumbai corridor" />
              <svg viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                <path d={quadD(CURVES.KJ)} fill="none" stroke="#237B57" strokeWidth="10" strokeLinecap="round" />
                <path d={quadD(CURVES.JB)} fill="none" stroke="#CF483D" strokeWidth="8" strokeDasharray="14 10" strokeLinecap="round" />
                <path d={quadD(CURVES.JC)} fill="none" stroke="#237B57" strokeWidth="10" strokeLinecap="round" />
                <circle cx={MAP_NODES.K.x} cy={MAP_NODES.K.y} r="14" fill="#FFFFFF" stroke="#263331" strokeWidth="5" />
                <circle cx={MAP_NODES.J.x} cy={MAP_NODES.J.y} r="14" fill="#FFFFFF" stroke="#263331" strokeWidth="5" />
                <image href="/assets/hosp-a.webp" x={MAP_NODES.A.x - 36} y={MAP_NODES.A.y - 44} width="72" height="62" opacity="0.88" />
                <image href="/assets/hosp-b.webp" x={MAP_NODES.B.x - 38} y={MAP_NODES.B.y - 46} width="76" height="66" opacity="0.9" />
                <image href="/assets/hosp-c.webp" x={MAP_NODES.C.x - 38} y={MAP_NODES.C.y - 46} width="76" height="66" opacity="0.9" />
                <circle cx={MAP_NODES.A.x} cy={MAP_NODES.A.y} r="22" fill="#FFFFFF" stroke="#CF483D" strokeWidth="6" />
                <circle cx={MAP_NODES.B.x} cy={MAP_NODES.B.y} r="24" fill="#FFFFFF" stroke="#CF483D" strokeWidth="6" />
                <circle cx={MAP_NODES.C.x} cy={MAP_NODES.C.y} r="24" fill="#123B3A" stroke="#237B57" strokeWidth="6" />
                <image href="/assets/amb-se.webp" x={MAP_NODES.J.x - 42} y={MAP_NODES.J.y - 46} width="88" height="72" />
              </svg>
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
