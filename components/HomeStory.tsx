'use client'

import { useEffect, useRef, useState } from 'react'
import { MIN, START } from '../src/domain.ts'
import type { Decision } from '../src/domain.ts'
import { WindowBar } from './WindowBar'

type Chapter = {
  id: 'descend' | 'match' | 'adapt' | 'arrive'
  range: [number, number]
  jumpAt: number
  kicker: string
  title: string
  heroSubtitle?: string
  body: string
}

const CHAPTERS: Chapter[] = [
  {
    id: 'descend',
    range: [0, 0.2],
    jumpAt: 0.0,
    kicker: '01 · DESCEND',
    title: 'The right hospital. Ready when you arrive.',
    heroSubtitle:
      'Emergency coordination that connects clinical needs, hospital readiness and changing roads.',
    body: 'A 10-minute transfer can turn into 40 minutes during peak traffic or monsoon waterlogging. Proximity alone sends ambulances to doors without an open slot.',
  },
  {
    id: 'match',
    range: [0.2, 0.45],
    jumpAt: 0.34,
    kicker: '02 · MATCH',
    title: 'Nearest A has no slot; B qualifies at 10–13 min',
    body: 'Hard capability and freshness gates exclude A · BKC (0 slots) immediately. B · Sion (10–13 min) and backup C · Chembur (14–17 min) qualify from Kurla.',
  },
  {
    id: 'adapt',
    range: [0.45, 0.75],
    jumpAt: 0.62,
    kicker: '03 · COMMIT & ADAPT',
    title: 'Flooding at 17:04 triggers a −5 min breach — never a silent reroute',
    body: 'B accepted through 17:16 (+3 min COVERED). Waterlogging closes the Kurla low road; detouring pushes latest ETA to 17:21 (−5 min BREACH). B declines, operator approves C (+7 min COVERED).',
  },
  {
    id: 'arrive',
    range: [0.75, 1.01],
    jumpAt: 0.9,
    kicker: '04 · ARRIVE',
    title: 'Every role stays aligned on one verified destination',
    body: 'The driver keeps an approved corridor, the receiving desk prepares the right team, the crew records handoff, and the family sees only minimal approved progress.',
  },
]

// Corridor layout inside a 1200x680 viewBox, keeping the upper-left corner clear
// for the editorial headline/chapter card and the bottom strip clear for the docked WindowBar.
const MAP_NODES = {
  K: { x: 210, y: 360, label: 'Kurla' },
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

function illustrativeWindow(progress: number): {
  stage: 'accepted' | 'reconfirm' | 'diverted'
  phaseLabel: string
  now: number
  destination: string
  earliest: number
  latest: number
  windowState: Decision['window']
  alertStatus: 'accepted' | 'reconfirm'
} {
  if (progress < 0.56) {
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
  if (progress < 0.69) {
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

  const activeChapter =
    CHAPTERS.find((c) => progress >= c.range[0] && progress < c.range[1]) ?? CHAPTERS[3]
  const ill = illustrativeWindow(progress)

  // Deterministic, reversible scroll choreography (0 -> 1)
  // 0.00–0.20: Descend (aerial photo zooms gently; map stays hidden so zero collision with hero text)
  // 0.20–0.45: Match (cross-fade to ivory map; pins and green route to B draw in)
  // 0.45–0.75: Commit & adapt (docked WindowBar transitions +3m -> flood -> -5m -> C +7m)
  // 0.75–1.00: Arrive (ambulance glides J -> C; ending card appears)
  const crossFade = clamp01((progress - 0.16) / 0.18) // 0 = aerial, 1 = ivory map
  const aerialScale = 1 + clamp01(progress / 0.34) * 0.14
  const mapScale = lerp(1.06, 1.0, clamp01((progress - 0.16) / 0.24))
  const cloudOpacity = clamp01(1 - (progress - 0.05) / 0.26)
  const cloudDrift = clamp01(progress / 0.32)

  const pinsOpacity = clamp01((progress - 0.22) / 0.12)
  const routeDraw = clamp01((progress - 0.28) / 0.14)
  // Visual flags and the B pin label all follow the same stage as the docked WindowBar:
  // accepted (10–13m) → flood reconfirm (−5m) → desk declines + C proposed.
  const showFlood = ill.stage !== 'accepted'
  const showC = ill.stage === 'diverted'
  const bPinLabel =
    ill.stage === 'diverted'
      ? 'B · declined'
      : ill.stage === 'reconfirm'
        ? 'B · reconfirm (−5m)'
        : 'B · Sion · 10–13m'
  const showWindowBar = progress >= 0.45
  const showEndingCard = progress >= 0.84

  // Ambulance position along K -> J -> C
  let ambX: number = MAP_NODES.K.x
  let ambY: number = MAP_NODES.K.y
  if (progress >= 0.36 && progress < 0.56) {
    const t = clamp01((progress - 0.36) / 0.2)
    ambX = lerp(MAP_NODES.K.x, MAP_NODES.J.x, t)
    ambY = lerp(MAP_NODES.K.y, MAP_NODES.J.y, t)
  } else if (progress >= 0.56 && progress < 0.75) {
    ambX = MAP_NODES.J.x
    ambY = MAP_NODES.J.y
  } else if (progress >= 0.75) {
    const t = clamp01((progress - 0.75) / 0.2)
    ambX = lerp(MAP_NODES.J.x, MAP_NODES.C.x, t)
    ambY = lerp(MAP_NODES.J.y, MAP_NODES.C.y, t)
  }

  const chapterCardCompact = progress >= 0.22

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
          background: rgba(255, 255, 255, 0.8);
        }
        .aw-hs-nav-cta:hover {
          background: var(--forest);
          color: #ffffff;
        }
        .aw-hs-story {
          position: relative;
          height: 380vh;
          z-index: 1;
        }
        .aw-hs-sticky {
          position: sticky;
          top: 49px;
          height: calc(100vh - 49px);
          min-height: 540px;
          overflow: hidden;
          background: #eef0ea;
        }
        .aw-hs-layer {
          position: absolute;
          inset: 0;
          overflow: hidden;
          pointer-events: none;
        }
        .aw-hs-photo {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          display: block;
          will-change: transform, opacity;
        }
        .aw-hs-aerial-scrim {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse 66% 58% at 22% 28%, rgba(250, 249, 244, 0.88) 0%, rgba(248, 247, 241, 0.56) 52%, rgba(245, 245, 240, 0.08) 100%),
            linear-gradient(to bottom, rgba(245, 245, 240, 0.25) 0%, transparent 45%, rgba(18, 59, 58, 0.14) 100%);
        }
        .aw-hs-map-svg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
        }
        .aw-hs-cloud {
          position: absolute;
          border-radius: 999px;
          filter: blur(26px);
          background: rgba(255, 255, 255, 0.72);
          pointer-events: none;
          will-change: transform, opacity;
          max-width: 100%;
          max-height: 100%;
        }
        .aw-hs-overlay {
          position: relative;
          z-index: 10;
          height: 100%;
          padding: 24px 32px 18px;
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
          max-width: 560px;
          transition: max-width 220ms ease, padding 220ms ease, background 220ms ease, box-shadow 220ms ease;
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 10px 4px;
        }
        .aw-hs-copy.is-compact {
          max-width: 400px;
          background: rgba(255, 255, 255, 0.92);
          backdrop-filter: blur(8px);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 14px 16px;
          box-shadow: 0 8px 24px rgba(18, 59, 58, 0.08);
        }
        .aw-hs-kicker {
          font-size: 11.5px;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: var(--approved);
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .aw-hs-copy h1 {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: clamp(30px, 4.1vw, 52px);
          line-height: 1.08;
          color: var(--forest);
          letter-spacing: -0.015em;
        }
        .aw-hs-copy.is-compact h1 {
          font-size: clamp(19px, 1.85vw, 24px);
          line-height: 1.22;
        }
        .aw-hs-copy p {
          font-size: 15.5px;
          line-height: 1.5;
          color: #2c403d;
          max-width: 460px;
        }
        .aw-hs-copy.is-compact p {
          font-size: 13px;
          line-height: 1.45;
        }
        .aw-hs-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 4px;
        }
        .aw-hs-stepper {
          pointer-events: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          background: rgba(255, 255, 255, 0.88);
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
          padding: 2px 6px;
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
        .aw-hs-scroll-cue {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.88);
          border: 1px solid var(--border);
          color: var(--forest);
          font-size: 12.5px;
          font-weight: 600;
          animation: aw-hs-bob 2.2s ease-in-out infinite;
        }
        @keyframes aw-hs-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(3px); }
        }
        .aw-hs-window-dock {
          pointer-events: auto;
          width: min(820px, 100%);
        }
        .aw-hs-ending-card {
          pointer-events: auto;
          background: rgba(255, 255, 255, 0.96);
          border: 1px solid var(--forest);
          border-radius: 12px;
          padding: 14px 16px;
          max-width: 350px;
          box-shadow: 0 10px 28px rgba(18, 59, 58, 0.14);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .aw-hs-ending-card small {
          color: var(--muted);
          font-size: 12px;
        }
        .aw-hs-static-fallback {
          display: none;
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
        .aw-hs-fallback-hero {
          position: relative;
          border-radius: 14px;
          overflow: hidden;
          border: 1px solid var(--border);
          min-height: 290px;
          display: flex;
          align-items: flex-end;
        }
        .aw-hs-fallback-hero > img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .aw-hs-fallback-map {
          display: none;
        }
        .aw-hs-fallback-hero-body {
          position: relative;
          z-index: 2;
          background: linear-gradient(to top, rgba(245, 245, 240, 0.97) 55%, rgba(245, 245, 240, 0.65) 100%);
          padding: 20px;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .aw-hs-fallback-hero-body h1,
        .aw-hs-fallback-hero-body h2 {
          font-family: Georgia, 'Times New Roman', serif;
          font-size: clamp(24px, 5vw, 34px);
          color: var(--forest);
          line-height: 1.15;
        }
        .aw-hs-fallback-chapters {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 12px;
        }
        @media (max-width: 820px), (prefers-reduced-motion: reduce) {
          .aw-hs-story {
            display: none;
          }
          .aw-hs-static-fallback {
            display: block;
            padding: 18px 16px 24px;
          }
          .aw-hs-scroll-cue {
            animation: none;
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
          .aw-hs-static-fallback {
            padding: 14px 14px 22px;
          }
          .aw-hs-static-fallback .ia-home-container {
            gap: 14px;
          }
          .aw-hs-fallback-hero {
            display: flex;
            flex-direction: column;
            align-items: stretch;
            min-height: 0;
            background: #eef0ea;
          }
          .aw-hs-fallback-hero > img {
            display: none;
          }
          .aw-hs-fallback-map {
            display: block;
            position: relative;
            height: clamp(150px, 44vw, 190px);
            overflow: hidden;
            border-bottom: 1px solid var(--border);
            background: #eef0ea;
          }
          .aw-hs-fallback-map > img {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: center 46%;
          }
          .aw-hs-fallback-map svg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            display: block;
          }
          .aw-hs-fallback-hero-body {
            background: #fcfcf9;
            padding: 16px;
            gap: 8px;
          }
          .aw-hs-fallback-hero-body h1,
          .aw-hs-fallback-hero-body h2 {
            font-size: 25px;
            line-height: 1.12;
          }
          .aw-hs-fallback-hero-body .aw-hs-actions a {
            flex: 1 1 auto;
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

      {/* Scroll-driven 4-chapter sticky story (desktop + motion enabled) */}
      <section
        id="story"
        ref={storyRef}
        className="aw-hs-story"
        aria-label="Mumbai in Motion interactive story"
      >
        <div className="aw-hs-sticky">
          {/* Layer 1: Editorial aerial Mumbai backdrop */}
          <div className="aw-hs-layer" style={{ opacity: 1 - crossFade }}>
            <img
              src="/assets/mumbai-aerial-hero.webp"
              alt="Aerial view of Mumbai coastal corridor drifting through soft morning cloud"
              className="aw-hs-photo"
              style={{ transform: `scale(${aerialScale})` }}
            />
            <div className="aw-hs-aerial-scrim" />
          </div>

          {/* Layer 2: Ivory Atlas overhead map + crisp vector corridor overlay */}
          <div
            className="aw-hs-layer"
            style={{
              opacity: crossFade,
              transform: `scale(${mapScale})`,
              transformOrigin: 'center center',
            }}
          >
            <img
              src="/assets/mumbai-ivory-map.webp"
              alt="Architectural ivory relief map of Mumbai corridor"
              className="aw-hs-photo"
              style={{ opacity: 0.92 }}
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
                  id="aw-hs-flood-hatch"
                  width="12"
                  height="12"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="12" stroke="#CF483D" strokeWidth="4" />
                </pattern>
                <filter id="aw-hs-pin-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#123B3A" floodOpacity="0.18" />
                </filter>
              </defs>

              <g opacity={pinsOpacity}>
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

                {/* Active green route (draws cleanly on scroll) */}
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
                {!showC && routeDraw > 0.2 && (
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
                      stroke="url(#aw-hs-flood-hatch)"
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
                    <g transform="translate(740 312)" filter="url(#aw-hs-pin-shadow)">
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

                {/* Junction nodes K, J, L */}
                {([MAP_NODES.K, MAP_NODES.J, MAP_NODES.L] as const).map((n) => (
                  <g key={n.label} transform={`translate(${n.x} ${n.y})`}>
                    <circle r="11" fill="#FFFFFF" stroke="#263331" strokeWidth="4" />
                    <text
                      y={n.y < 200 ? -22 : 31}
                      textAnchor="middle"
                      fontSize="16"
                      fontWeight="700"
                      fill="#263331"
                      stroke="#F5F5F0"
                      strokeWidth="5"
                      paintOrder="stroke"
                    >
                      {n.label}
                    </text>
                  </g>
                ))}

                {/* Facility A · BKC (excluded, no slot) — well clear of top-left hero text */}
                <g transform={`translate(${MAP_NODES.A.x} ${MAP_NODES.A.y})`} filter="url(#aw-hs-pin-shadow)">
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
                <g transform={`translate(${MAP_NODES.B.x} ${MAP_NODES.B.y})`} filter="url(#aw-hs-pin-shadow)">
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
                <g transform={`translate(${MAP_NODES.C.x} ${MAP_NODES.C.y})`} filter="url(#aw-hs-pin-shadow)">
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

                {/* Transparent isometric ambulance gliding along the corridor */}
                <g transform={`translate(${ambX} ${ambY})`}>
                  <ellipse cx="0" cy="18" rx="34" ry="12" fill="#123B3A" opacity="0.18" />
                  <image
                    href="/assets/ambulance-iso.png"
                    x="-46"
                    y="-52"
                    width="92"
                    height="76"
                    preserveAspectRatio="xMidYMid meet"
                  />
                </g>
              </g>
            </svg>
          </div>

          {/* Translucent atmospheric cloud mist layers parting on scroll */}
          <div className="aw-hs-layer" style={{ opacity: cloudOpacity }} aria-hidden="true">
            <div
              className="aw-hs-cloud"
              style={{
                width: '48vw',
                height: '28vh',
                top: '6%',
                left: '-8%',
                transform: `translate(${-cloudDrift * 18}vw, ${-cloudDrift * 4}vh)`,
              }}
            />
            <div
              className="aw-hs-cloud"
              style={{
                width: '44vw',
                height: '24vh',
                top: '18%',
                right: '-10%',
                transform: `translate(${cloudDrift * 20}vw, ${-cloudDrift * 5}vh)`,
              }}
            />
            <div
              className="aw-hs-cloud"
              style={{
                width: '56vw',
                height: '22vh',
                bottom: '4%',
                left: '18%',
                transform: `translate(${-cloudDrift * 12}vw, ${cloudDrift * 8}vh)`,
              }}
            />
          </div>

          {/* Editorial overlay */}
          <div className="aw-hs-overlay">
            <div className="aw-hs-top-row">
              <div className={'aw-hs-copy' + (chapterCardCompact ? ' is-compact' : '')}>
                <span className="aw-hs-kicker">
                  <span>{activeChapter.kicker}</span>
                  {progress >= 0.45 && (
                    <span className="ia-chip ia-chip-neutral" style={{ fontSize: 11 }}>
                      {ill.phaseLabel}
                    </span>
                  )}
                </span>
                <h1>{activeChapter.title}</h1>
                <p>
                  {progress < 0.2 ? activeChapter.heroSubtitle : activeChapter.body}
                </p>
                {!chapterCardCompact && (
                  <div className="aw-hs-actions">
                    <a className="ia-btn-primary" href="?role=dispatch&director=1&split=1">
                      Run the 75-second demo
                    </a>
                    <a className="ia-btn-secondary" href="#seats">
                      Choose a workspace
                    </a>
                  </div>
                )}
              </div>

              {/* Compact chapter navigation dots */}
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
              {!showWindowBar && (
                <div className="aw-hs-scroll-cue" aria-hidden="true">
                  <span>Scroll to follow Kurla → Sion → Chembur</span>
                  <span>↓</span>
                </div>
              )}

              {showWindowBar && (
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
                      id: 'ill-1',
                      facility: ill.destination,
                      status: ill.alertStatus,
                      sentAt: START,
                      replyBy: START + 90_000,
                      until: ill.windowState.deadline,
                    }}
                  />
                </div>
              )}

              {showEndingCard && (
                <div className="aw-hs-ending-card">
                  <span className="ia-chip ia-chip-ok" style={{ alignSelf: 'flex-start' }}>
                    Synthetic Mumbai demo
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

      {/* Crisp static fallback for prefers-reduced-motion and narrow mobile viewports */}
      <section className="aw-hs-static-fallback" aria-label="Mumbai in Motion summary">
        <div className="ia-home-container">
          <div className="aw-hs-fallback-hero">
            <img
              src="/assets/mumbai-aerial-hero.webp"
              alt="Aerial view of Mumbai coastal corridor"
            />
            <div className="aw-hs-fallback-map" aria-hidden="true">
              <img src="/assets/mumbai-ivory-map.webp" alt="" />
              <svg viewBox="0 0 360 176" preserveAspectRatio="xMidYMid meet" focusable="false">
                {/* Corridor roads */}
                <path
                  d="M60 98 L140 98 L220 58 L296 84"
                  fill="none"
                  stroke="#94A8A1"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M60 98 L166 62"
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M140 98 L166 62"
                  fill="none"
                  stroke="#B8C4BF"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M140 98 L248 134"
                  fill="none"
                  stroke="#6B7F94"
                  strokeWidth="3.5"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
                {/* Approved green route Kurla → Kurla Jct → B · Sion */}
                <path
                  d="M60 98 L140 98 L220 58 L296 84"
                  fill="none"
                  stroke="#237B57"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Nodes */}
                <circle cx="220" cy="58" r="6" fill="#FFFFFF" stroke="#263331" strokeWidth="2.5" />
                <circle cx="60" cy="98" r="8" fill="#FFFFFF" stroke="#263331" strokeWidth="3" />
                <text
                  x="60"
                  y="121"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#263331"
                  stroke="#F5F5F0"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                >
                  Kurla
                </text>
                <circle cx="140" cy="98" r="8" fill="#FFFFFF" stroke="#263331" strokeWidth="3" />
                <text
                  x="140"
                  y="121"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#263331"
                  stroke="#F5F5F0"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                >
                  Kurla Jct
                </text>
                {/* A · BKC excluded */}
                <circle cx="166" cy="62" r="10.5" fill="#FFFFFF" stroke="#CF483D" strokeWidth="3.5" />
                <text x="166" y="65.8" textAnchor="middle" fontSize="10" fontWeight="700" fill="#263331">
                  A
                </text>
                <rect x="114" y="16" width="104" height="20" rx="10" fill="#FFFFFF" stroke="#E8B5B0" strokeWidth="1.5" />
                <text x="166" y="30" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#CF483D">
                  A · BKC · no slot
                </text>
                {/* B · Sion qualified */}
                <circle
                  cx="296"
                  cy="84"
                  r="17.5"
                  fill="none"
                  stroke="#237B57"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  opacity="0.7"
                />
                <circle cx="296" cy="84" r="12" fill="#123B3A" stroke="#237B57" strokeWidth="3.5" />
                <text x="296" y="88" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">
                  B
                </text>
                <rect x="235" y="38" width="118" height="20" rx="10" fill="#FFFFFF" stroke="#B9D6C9" strokeWidth="1.5" />
                <text x="294" y="52" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#123B3A">
                  B · Sion · 10–13m
                </text>
                {/* C · Chembur backup */}
                <circle cx="248" cy="134" r="10.5" fill="#FFFFFF" stroke="#6B7F94" strokeWidth="3.5" />
                <text x="248" y="137.8" textAnchor="middle" fontSize="10" fontWeight="700" fill="#263331">
                  C
                </text>
                <rect x="184" y="150" width="132" height="20" rx="10" fill="#FFFFFF" stroke="#CBD5DC" strokeWidth="1.5" />
                <text x="250" y="164" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#405366">
                  C · Chembur · 14–17m
                </text>
                <image
                  href="/assets/ambulance-iso.png"
                  x="78"
                  y="72"
                  width="42"
                  height="33"
                  preserveAspectRatio="xMidYMid meet"
                />
              </svg>
            </div>
            <div className="aw-hs-fallback-hero-body">
              <span className="aw-hs-kicker">01 · DESCEND · SYNTHETIC DEMO</span>
              <h2>The right hospital. Ready when you arrive.</h2>
              <p>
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
            </div>
          </div>
          <div className="aw-hs-fallback-chapters">
            {CHAPTERS.slice(1).map((ch) => (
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

      {/* Choose your seat — 6 role cards, cleanly separated with zero bleed-over */}
      <section id="seats" className="ia-home-section aw-hs-seats-below">
        <div className="ia-home-container">
          <div className="ia-seats-head">
            <div>
              <h2>Choose your seat</h2>
              <p>Demo access, no sign-in. Each role uses scoped server projections.</p>
            </div>
            <a className="ia-btn-primary" href="?role=dispatch&director=1">
              Auto-play with Demo Director
            </a>
          </div>
          <div className="ia-seats-grid">
            <a className="ia-seat-card" href="?role=dispatch">
              <span className="ia-chip ia-chip-neutral">Demo access, no sign-in</span>
              <h3>Dispatcher</h3>
              <p>Compare candidates, approve destinations, phone-verify silent desks, manage diversions.</p>
              <small>Cannot see: private patient identifiers (opaque case IDs only).</small>
            </a>
            <a className="ia-seat-card" href="?role=desk&facility=B">
              <span className="ia-chip ia-chip-neutral">Demo access, no sign-in</span>
              <h3>Hospital desk (B · Sion)</h3>
              <p>Acknowledge pre-alerts, accept through a deadline, extend or decline.</p>
              <small>Cannot see: other hospitals&apos; routes, alerts, or fleet queues.</small>
            </a>
            <a className="ia-seat-card" href="?role=crew">
              <span className="ia-chip ia-chip-neutral">Demo access, no sign-in</span>
              <h3>Clinical crew</h3>
              <p>Edit required resources, report arrival, record care-first handoff or refusal.</p>
              <small>Cannot see: full hospital census tables or simulation controls.</small>
            </a>
            <a className="ia-seat-card" href="?role=driver">
              <span className="ia-chip ia-chip-neutral">Demo access, no sign-in</span>
              <h3>Driver</h3>
              <p>Follow approved route &amp; ETA, acknowledge route changes, opt-in Device GPS.</p>
              <small>Cannot see: hospital tables, clinical notes, or admin sidebars.</small>
            </a>
            <a className="ia-seat-card" href="?role=simulation">
              <span className="ia-chip ia-chip-neutral">Demo access, no sign-in</span>
              <h3>Simulation lab</h3>
              <p>Trigger flood/peak/closures, run Break It scenarios, inspect stage-bound checks &amp; benchmarks.</p>
              <small>Lab controls are isolated from operational role views.</small>
            </a>
            <a className="ia-seat-card" href="?role=dispatch&director=1&split=1">
              <span className="ia-chip ia-chip-ok">Recommended demo</span>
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
