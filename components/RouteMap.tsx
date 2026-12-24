'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { edges } from '../src/roads.ts'
import {
  MUMBAI_CONTEXT_ATTRIBUTION,
  MUMBAI_CONTEXT_HOSPITALS,
  MUMBAI_FLOOD_ZONES,
} from '../src/mumbaiContext.ts'
import type { Option } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import type { GpsFix } from '../src/gps.ts'
import { time } from './shared'
import {
  AMBULANCE_SPRITES,
  CORRIDOR_NODES,
  FLOOD_WASH_URL,
  HOSPITAL_SPRITES,
  MAP_ASSET_URL,
  MAP_HEIGHT,
  MAP_WIDTH,
  clampPan,
  clampZoom,
  computeFocusCamera,
  getAtlasPairInfo,
  getClosedEdgeLabel,
  getEdgeGeometry,
  headingFromVector,
  isFacilityNode,
  metersToMapRadius,
  projectGpsToMap,
  sampleQuadBezier,
  shouldShowFacilityD,
  type AmbulanceHeading,
  type Point,
} from './mapCorridor'

type HoverInfo =
  | { kind: 'edge'; id: string; x: number; y: number }
  | { kind: 'node'; id: string; x: number; y: number }
  | { kind: 'osm-hospital'; id: string; x: number; y: number }
  | { kind: 'gps'; x: number; y: number }
  | null

type AnimState = {
  x: number
  y: number
  heading: AmbulanceHeading
  moving: boolean
}

const ANIM_DURATION_MS = 720

const SCOPED_CSS = `
@keyframes ia-rm-flow {
  from { stroke-dashoffset: 36; }
  to { stroke-dashoffset: 0; }
}
@keyframes ia-rm-pulse {
  0%, 100% { opacity: 0.72; transform: scale(1); }
  50% { opacity: 0.25; transform: scale(1.18); }
}
.ia-rm-flow {
  animation: ia-rm-flow 1.35s linear infinite;
}
.ia-rm-gps-pulse {
  transform-box: fill-box;
  transform-origin: center;
  animation: ia-rm-pulse 2.2s ease-in-out infinite;
}
.ia-rm-node-btn {
  cursor: pointer;
  outline: none;
}
.ia-rm-node-btn:focus-visible .ia-rm-focus-ring {
  opacity: 1;
}
.ia-map-stage .ia-rm-viewport {
  position: relative;
  width: 100%;
  min-height: 290px;
  height: 100%;
  flex: 1 1 auto;
  overflow: hidden;
  border-radius: var(--radius, 10px);
}
.ia-map-stage.ia-map-bleed .ia-rm-viewport {
  min-height: 240px;
  max-height: 62vh;
}
.ia-map-stage .ia-rm-viewport .ia-rm-svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  max-height: none;
}
.ia-map-float-tl,
.ia-map-float-tr,
.ia-map-float-bl,
.ia-map-float-br {
  position: absolute;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: calc(100% - 20px);
}
.ia-map-float-tl {
  top: 10px;
  left: 10px;
  flex-wrap: wrap;
}
.ia-map-float-tr {
  top: 10px;
  right: 10px;
}
.ia-map-float-bl {
  bottom: 10px;
  left: 10px;
  flex-wrap: wrap;
}
.ia-map-float-br {
  bottom: 10px;
  right: 10px;
}
.ia-map-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(250, 250, 246, 0.88);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(18, 59, 58, 0.14);
  box-shadow: 0 2px 10px rgba(15, 47, 46, 0.08);
  font-size: 11.5px;
  line-height: 1.25;
  color: var(--graphite, #22302e);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ia-map-pill.is-alert {
  background: rgba(253, 236, 235, 0.94);
  border-color: rgba(185, 43, 39, 0.34);
  color: var(--critical, #b92b27);
  font-weight: 600;
}
.ia-map-float-controls {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(250, 250, 246, 0.88);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(18, 59, 58, 0.14);
  box-shadow: 0 2px 10px rgba(15, 47, 46, 0.08);
}
.ia-map-float-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--graphite, #22302e);
  border-radius: 999px;
  min-height: 24px;
  padding: 2px 8px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}
.ia-map-float-btn:hover:not(:disabled) {
  background: rgba(18, 59, 58, 0.08);
}
.ia-map-float-btn.is-active {
  background: var(--forest, #123b3a);
  color: #ffffff;
}
.ia-map-float-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ia-map-float-sep {
  width: 1px;
  height: 14px;
  background: rgba(18, 59, 58, 0.16);
  margin: 0 2px;
  flex: 0 0 auto;
}
.ia-map-float-legend {
  gap: 9px;
  font-size: 11px;
  color: var(--muted, #4b5e5b);
  font-weight: 500;
}
.ia-map-float-legend > span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.ia-map-float-eta {
  font-size: 12px;
  font-weight: 700;
  color: var(--forest, #123b3a);
}
.ia-map-tooltip {
  position: absolute;
  pointer-events: none;
  z-index: 10;
  min-width: 168px;
  max-width: 248px;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid var(--border, #cbd5d1);
  border-radius: 8px;
  padding: 7px 10px;
  box-shadow: 0 8px 22px rgba(18, 59, 58, 0.16);
  font-size: 11.5px;
  line-height: 1.35;
  color: var(--graphite, #22302e);
}
@media (max-height: 700px) {
  .ia-map-stage:not(.ia-map-bleed) .ia-rm-viewport {
    min-height: 230px;
  }
}
@media (min-height: 1000px) {
  .ia-map-stage:not(.ia-map-bleed) .ia-rm-viewport {
    min-height: 500px;
  }
}
@media (max-width: 640px) {
  .ia-map-float-tr {
    max-width: calc(100% - 20px);
    overflow-x: auto;
  }
  .ia-map-float-tl {
    top: 46px;
  }
  .ia-map-float-btn {
    padding: 2px 7px;
    min-height: 26px;
  }
}
@media (max-width: 520px) {
  .ia-map-stage:not(.ia-map-bleed) .ia-rm-viewport {
    min-height: 200px;
    max-height: 260px;
  }
  .ia-map-stage.ia-map-bleed .ia-rm-viewport {
    min-height: 240px;
    max-height: 300px;
  }
  .ia-map-float-legend .ia-map-legend-pos {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ia-rm-flow,
  .ia-rm-gps-pulse {
    animation: none;
  }
}
`

function estimatePillWidth(text: string, scale = 1): number {
  return Math.max(Math.ceil(50 * scale), Math.ceil(text.length * 6.8 * scale + 20 * scale))
}

function isExcludedOption(opt?: Option): boolean {
  return Boolean(opt?.reasons.some((r) => /excluded|declined/i.test(r)))
}

function getFacilityBadge(opt?: Option): { text: string; tone: 'ok' | 'warn' | 'bad' } | null {
  if (!opt) return null
  if (isExcludedOption(opt)) return { text: 'Declined', tone: 'bad' }
  if (!opt.route) return { text: 'No route', tone: 'bad' }
  if (opt.status === 'unavailable') {
    if (opt.reasons.some((r) => /withdrawn/i.test(r))) return { text: 'Withdrawn', tone: 'bad' }
    if (opt.reasons.some((r) => /slot unavailable/i.test(r))) return { text: 'No slot', tone: 'bad' }
    if (opt.reasons.some((r) => /capability missing/i.test(r))) return { text: 'No cap', tone: 'bad' }
    if (opt.reasons.some((r) => /coverage ends/i.test(r))) return { text: 'Late', tone: 'bad' }
    if (opt.reasons.some((r) => /unavailable/i.test(r))) return { text: 'Full', tone: 'bad' }
    return { text: 'Closed', tone: 'bad' }
  }
  if (opt.status === 'unverified') {
    return { text: `${opt.route.low}–${opt.route.high}m`, tone: 'warn' }
  }
  return { text: `${opt.route.low}–${opt.route.high}m`, tone: 'ok' }
}

function formatStatusLabel(status?: 'qualified' | 'unverified' | 'unavailable', opt?: Option): string {
  if (opt && isExcludedOption(opt)) return 'Excluded / declined'
  if (opt && opt.reasons.some((r) => /withdrawn/i.test(r))) return 'Withdrawn'
  if (status === 'qualified') return 'Qualified'
  if (status === 'unverified') return 'Unverified'
  if (status === 'unavailable') return 'Unavailable'
  return 'Junction'
}

const GHOST_UNIT_OFFSETS: Record<string, { dx: number; dy: number }> = {
  K: { dx: 0, dy: -46 },
  J: { dx: -24, dy: -36 },
  L: { dx: 24, dy: -20 },
  A: { dx: 24, dy: 20 },
  B: { dx: -24, dy: 24 },
  C: { dx: -24, dy: -24 },
  D: { dx: 24, dy: -20 },
}

export function RouteMap({
  v,
  previewId,
  fullBleed = false,
  gpsFix,
  onSelectFacility,
}: {
  v: View
  previewId?: string | null
  fullBleed?: boolean
  gpsFix?: GpsFix | null
  onSelectFacility?: (id: string) => void
}) {
  const [schematic, setSchematic] = useState(false)
  const [showCivic, setShowCivic] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [hover, setHover] = useState<HoverInfo>(null)

  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 })

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startClientX: number
    startClientY: number
    startPanX: number
    startPanY: number
    moved: boolean
  } | null>(null)

  const mapMode: 'atlas' | 'schematic' = schematic ? 'schematic' : 'atlas'
  const civicActive = showCivic && !schematic

  // Smooth animated ambulance marker state
  const targetNodeId = v.position && CORRIDOR_NODES[v.position] ? v.position : null
  const initialPt = targetNodeId ? CORRIDOR_NODES[targetNodeId] : CORRIDOR_NODES.K
  const [ambPos, setAmbPos] = useState<AnimState>({
    x: initialPt.x,
    y: initialPt.y,
    heading: 'ne',
    moving: false,
  })
  const prevRef = useRef<{ caseId: string; nodeId: string | null; x: number; y: number; heading: AmbulanceHeading }>({
    caseId: v.caseId,
    nodeId: targetNodeId,
    x: initialPt.x,
    y: initialPt.y,
    heading: 'ne',
  })
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (!targetNodeId) return
    const dest = CORRIDOR_NODES[targetNodeId]
    if (!dest) return

    const prev = prevRef.current
    const caseChanged = prev.caseId !== v.caseId
    const sameNode = prev.nodeId === targetNodeId
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }

    if (caseChanged || sameNode || !prev.nodeId || prefersReduced) {
      const nextHeading: AmbulanceHeading = caseChanged
        ? 'ne'
        : sameNode
          ? prev.heading
          : headingFromVector(dest.x - prev.x, dest.y - prev.y, prev.heading)
      prevRef.current = {
        caseId: v.caseId,
        nodeId: targetNodeId,
        x: dest.x,
        y: dest.y,
        heading: nextHeading,
      }
      setAmbPos({
        x: dest.x,
        y: dest.y,
        heading: nextHeading,
        moving: false,
      })
      return
    }

    const fromId = prev.nodeId
    const forwardEdge = edges.find((e) => e.from === fromId && e.to === targetNodeId)
    const reverseEdge = !forwardEdge
      ? edges.find((e) => e.from === targetNodeId && e.to === fromId)
      : undefined
    const edgeGeom = forwardEdge
      ? getEdgeGeometry(forwardEdge.from, forwardEdge.to, forwardEdge.id, mapMode)
      : reverseEdge
        ? getEdgeGeometry(reverseEdge.from, reverseEdge.to, reverseEdge.id, mapMode)
        : null

    const startPt: Point = { x: prev.x, y: prev.y }
    const cpPt: Point = edgeGeom ? edgeGeom.cp : { x: (startPt.x + dest.x) / 2, y: (startPt.y + dest.y) / 2 }
    const endPt: Point = { x: dest.x, y: dest.y }
    const reversed = Boolean(reverseEdge)
    const initialHeading = headingFromVector(dest.x - startPt.x, dest.y - startPt.y, prev.heading)

    prevRef.current = {
      caseId: v.caseId,
      nodeId: targetNodeId,
      x: startPt.x,
      y: startPt.y,
      heading: initialHeading,
    }

    const edgeStart = edgeGeom ? (reversed ? edgeGeom.end : edgeGeom.start) : startPt
    const followCurve = Boolean(
      edgeGeom && Math.hypot(startPt.x - edgeStart.x, startPt.y - edgeStart.y) <= 4,
    )

    const startedAt = performance.now()
    const tick = (now: number) => {
      const rawT = Math.min(1, (now - startedAt) / ANIM_DURATION_MS)
      // Cubic ease-out for calm, confident arrival along the corridor
      const eased = 1 - Math.pow(1 - rawT, 3)
      const pt =
        followCurve && edgeGeom
          ? sampleQuadBezier(
              reversed ? edgeGeom.end : edgeGeom.start,
              cpPt,
              reversed ? edgeGeom.start : edgeGeom.end,
              eased,
            )
          : {
              x: startPt.x + (endPt.x - startPt.x) * eased,
              y: startPt.y + (endPt.y - startPt.y) * eased,
            }
      const nextHeading = headingFromVector(
        pt.x - prevRef.current.x,
        pt.y - prevRef.current.y,
        prevRef.current.heading,
      )
      const done = rawT >= 1
      prevRef.current = {
        caseId: v.caseId,
        nodeId: targetNodeId,
        x: pt.x,
        y: pt.y,
        heading: nextHeading,
      }
      setAmbPos({ x: pt.x, y: pt.y, heading: nextHeading, moving: !done })
      if (!done) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
      }
    }

    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [v.caseId, targetNodeId, mapMode])

  const hasD = shouldShowFacilityD(v, previewId)
  const visibleNodes = useMemo(
    () => Object.values(CORRIDOR_NODES).filter((n) => hasD || n.id !== 'D'),
    [hasD],
  )
  const visibleEdges = useMemo(
    () => edges.filter((e) => hasD || (e.from !== 'D' && e.to !== 'D')),
    [hasD],
  )

  const activeRoute = v.route ?? null
  const previewTarget =
    previewId && previewId !== v.destination
      ? previewId
      : !v.destination && v.role !== 'driver'
        ? (v.decision?.best ?? null)
        : null
  const previewRoute =
    previewTarget && previewTarget !== v.destination
      ? (v.decision?.options.find((o) => o.id === previewTarget)?.route ?? null)
      : null

  const closed = v.roads?.closed ?? []
  const coverage = v.decision?.window?.coverage

  const hasFloodClosure = closed.some(
    (id) =>
      id === 'flood' ||
      /flood|low/i.test(id) ||
      /low road|flood/i.test(edges.find((e) => e.id === id)?.label ?? ''),
  )
  const baseTrafficMult = v.roads?.peak ? 1.5 : 1
  const maxEdgeMult = Object.entries(v.roads?.multipliers ?? {}).reduce(
    (m, [edgeId, val]) => (closed.includes(edgeId) ? m : Math.max(m, val)),
    1,
  )
  const trafficMult = Number((baseTrafficMult * maxEdgeMult).toFixed(2))
  const trafficMultLabel = String(trafficMult)
  const trafficStatus =
    closed.length > 0
      ? hasFloodClosure
        ? trafficMult > 1
          ? `Flood closure · ${trafficMultLabel}× traffic`
          : 'Flood closure'
        : trafficMult > 1
          ? `Road closure · ${trafficMultLabel}× traffic`
          : 'Road closure'
      : trafficMult > 1
        ? v.roads?.peak
          ? `${trafficMultLabel}× peak traffic`
          : `${trafficMultLabel}× traffic`
        : 'Normal traffic'

  const compactMap = fullBleed && canvasSize.w > 0 && canvasSize.w < 520
  const uiScale = compactMap ? 1.28 : 1

  const otherActiveCases = useMemo(
    () =>
      (v.cases ?? []).filter(
        (c) =>
          c.caseId !== v.caseId &&
          c.journey !== 'handoff' &&
          c.journey !== 'cancelled' &&
          Boolean(CORRIDOR_NODES[c.position]),
      ),
    [v.cases, v.caseId],
  )
  const otherCasesByNode = useMemo(() => {
    const grouped = new Map<string, typeof otherActiveCases>()
    for (const c of otherActiveCases) {
      const list = grouped.get(c.position) ?? []
      list.push(c)
      grouped.set(c.position, list)
    }
    return grouped
  }, [otherActiveCases])

  const overlayRank = (id: string) => {
    if (closed.includes(id)) return 3
    if (activeRoute?.edges.includes(id)) return 2
    if (previewRoute?.edges.includes(id)) return 1
    if (hover?.kind === 'edge' && hover.id === id) return 0.5
    return 0
  }

  const edgeGeoms = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getEdgeGeometry>>()
    for (const e of visibleEdges) {
      map.set(e.id, getEdgeGeometry(e.from, e.to, e.id, mapMode))
    }
    return map
  }, [visibleEdges, mapMode])

  // In Atlas mode deduplicate bidirectional pairs so inactive background corridors draw as one quiet hairline.
  // Schematic mode retains all 16 directed edges with separated opposing lanes.
  const displayedEdges = useMemo(() => {
    if (schematic) return visibleEdges
    const hoveredEdgeId = hover?.kind === 'edge' ? hover.id : null
    const isHighlighted = (id: string) =>
      closed.includes(id) ||
      Boolean(activeRoute?.edges.includes(id)) ||
      Boolean(previewRoute?.edges.includes(id)) ||
      hoveredEdgeId === id
    return visibleEdges.filter((e) => {
      const pair = getAtlasPairInfo(e.id)
      if (!pair) return true
      if (isHighlighted(e.id)) return true
      if (isHighlighted(pair.sibling)) return false
      return e.id === pair.canonical
    })
  }, [schematic, visibleEdges, closed, activeRoute, previewRoute, hover])

  const vbW = MAP_WIDTH / zoom
  const vbH = MAP_HEIGHT / zoom
  const vbX = (MAP_WIDTH - vbW) / 2 + pan.x
  const vbY = (MAP_HEIGHT - vbH) / 2 + pan.y

  // The SVG renders with preserveAspectRatio="xMidYMid meet" so every hospital stays unclipped.
  // Compute the fitted content rect to keep HTML tooltips pixel-aligned.
  const sliceScale =
    canvasSize.w > 0 && canvasSize.h > 0 ? Math.min(canvasSize.w / vbW, canvasSize.h / vbH) : 0
  const renderedW = sliceScale > 0 ? vbW * sliceScale : 0
  const renderedH = sliceScale > 0 ? vbH * sliceScale : 0
  const offsetX = sliceScale > 0 ? (canvasSize.w - renderedW) / 2 : 0
  const offsetY = sliceScale > 0 ? (canvasSize.h - renderedH) / 2 : 0

  // Track the rendered canvas box so the HTML tooltip overlay maps viewBox
  // coordinates exactly onto the meet-fitted SVG.
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (w <= 0 || h <= 0) return
      setCanvasSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Non-passive wheel handler for smooth zoom without scrolling the page
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.12 : 0.89
      setZoom((prevZoom) => {
        const nextZoom = clampZoom(prevZoom * factor)
        setPan((prevPan) => clampPan(prevPan.x, prevPan.y, nextZoom))
        return nextZoom
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    // Do not capture clicks starting directly on interactive facility buttons
    if ((e.target as Element)?.closest?.('.ia-rm-node-btn')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    }
    setIsDragging(true)
  }

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const dxPx = e.clientX - d.startClientX
    const dyPx = e.clientY - d.startClientY
    if (Math.hypot(dxPx, dyPx) > 3) d.moved = true
    // Uniform px-per-viewBox-unit scale for slice/full-bleed rendering
    const pxPerUnit = Math.max(rect.width / vbW, rect.height / vbH)
    if (!Number.isFinite(pxPerUnit) || pxPerUnit <= 0) return
    const next = clampPan(
      d.startPanX - dxPx / pxPerUnit,
      d.startPanY - dyPx / pxPerUnit,
      zoom,
    )
    setPan(next)
  }

  const endDrag = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current
    if (d && d.pointerId === e.pointerId) {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
      dragRef.current = null
      setIsDragging(false)
    }
  }

  const resetView = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const focusRoute = useCallback(() => {
    const ids = activeRoute?.path ?? previewRoute?.path ?? (v.position ? [v.position] : [])
    const cam = computeFocusCamera(ids, 84, 1.62)
    setZoom(cam.zoom)
    setPan({ x: cam.panX, y: cam.panY })
  }, [activeRoute?.path, previewRoute?.path, v.position])

  const focusAmbulance = useCallback(() => {
    if (!v.position) return
    const cam = computeFocusCamera([v.position], 84, 1.62)
    setZoom(cam.zoom)
    setPan({ x: cam.panX, y: cam.panY })
  }, [v.position])

  const zoomBy = (delta: number) => {
    setZoom((prev) => {
      const next = clampZoom(prev + delta)
      setPan((p) => clampPan(p.x, p.y, next))
      return next
    })
  }

  // Device GPS fix projection (D-02)
  const hasDeviceCoords =
    gpsFix?.mode === 'device' && gpsFix.lat != null && gpsFix.lng != null
  const gpsPoint =
    hasDeviceCoords && !gpsFix.outsideCoverage
      ? projectGpsToMap(gpsFix.lat!, gpsFix.lng!)
      : null
  const gpsRadius = gpsPoint ? metersToMapRadius(gpsFix?.accuracy ?? null) : 0

  const handleFacilityActivate = (id: string) => {
    if (!onSelectFacility || !isFacilityNode(id)) return
    onSelectFacility(id)
  }

  const handleFacilityKeyDown = (e: ReactKeyboardEvent<SVGGElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleFacilityActivate(id)
    }
  }

  // Compute tooltip details
  const tooltipContent = useMemo(() => {
    if (!hover) return null
    if (hover.kind === 'edge') {
      const e = visibleEdges.find((x) => x.id === hover.id)
      if (!e) return null
      const mult = (v.roads?.peak ? 1.5 : 1) * (v.roads?.multipliers?.[e.id] ?? 1)
      const scaledLow = Math.ceil(e.low * mult)
      const scaledHigh = Math.ceil(e.high * mult)
      const isClosed = closed.includes(e.id)
      return {
        title: e.label,
        badge: isClosed ? getClosedEdgeLabel(e.id) : activeRoute?.edges.includes(e.id) ? 'Active' : previewRoute?.edges.includes(e.id) ? 'Preview' : 'Open',
        badgeTone: isClosed ? 'bad' : activeRoute?.edges.includes(e.id) ? 'ok' : 'neutral',
        lines: [
          `Travel: ${scaledLow}–${scaledHigh} min${mult !== 1 ? ` (base ${e.low}–${e.high}, ${mult.toFixed(2).replace(/\.00$/, '')}×)` : ''}`,
          `${CORRIDOR_NODES[e.from]?.label ?? e.from} → ${CORRIDOR_NODES[e.to]?.label ?? e.to}`,
        ],
      }
    }
    if (hover.kind === 'node') {
      const n = CORRIDOR_NODES[hover.id]
      if (!n) return null
      const opt = v.decision?.options.find((o) => o.id === hover.id)
      const fac = v.facilities?.find((f) => f.id === hover.id)
      const slotObs = fac?.observations.find((o) => o.resource === 'slot')
      const isFac = isFacilityNode(hover.id)
      const lines: string[] = []
      if (isFac && opt) {
        lines.push(opt.latest != null ? `ETA window: ${time(opt.earliest)}–${time(opt.latest)}` : 'No open route')
        if (slotObs) {
          lines.push(`Slot: ${slotObs.count} (${slotObs.basis} · ${slotObs.source})`)
        }
        if (opt.reasons.length > 0) {
          lines.push(opt.reasons[0])
        }
      } else {
        lines.push(n.district)
        if (hover.id === v.position) lines.push('Current ambulance node')
      }
      return {
        title: fac?.name ?? n.label,
        badge: isFac ? formatStatusLabel(opt?.status, opt) : 'Node',
        badgeTone:
          opt && isExcludedOption(opt)
            ? 'bad'
            : opt?.status === 'qualified'
              ? 'ok'
              : opt?.status === 'unverified'
                ? 'warn'
                : opt?.status === 'unavailable'
                  ? 'bad'
                  : 'neutral',
        lines,
      }
    }
    if (hover.kind === 'osm-hospital') {
      const h = MUMBAI_CONTEXT_HOSPITALS.find((x) => x.id === hover.id)
      if (!h) return null
      return {
        title: h.name,
        badge: 'OSM context',
        badgeTone: 'neutral',
        lines: [
          `Context only — no live capacity · ${h.sourceRef}`,
          `${h.area} · ${h.lat.toFixed(5)}, ${h.lng.toFixed(5)}`,
        ],
      }
    }
    if (hover.kind === 'gps' && gpsFix && hasDeviceCoords) {
      return {
        title: 'Device GPS fix',
        badge: gpsFix.status.replace('_', ' '),
        badgeTone: gpsFix.status === 'fresh' ? 'info' : 'warn',
        lines: [
          `${gpsFix.lat!.toFixed(5)}, ${gpsFix.lng!.toFixed(5)}`,
          `Accuracy: ±${gpsFix.accuracy ?? '—'} m (distinct from simulated unit)`,
        ],
      }
    }
    return null
  }, [hover, visibleEdges, v.roads, v.decision, v.facilities, v.position, closed, activeRoute, previewRoute, gpsFix, hasDeviceCoords])

  // Map SVG point to relative percent position for crisp HTML tooltip overlay
  const tooltipStyle = useMemo(() => {
    if (!hover) return undefined
    const px =
      canvasSize.w > 0 && sliceScale > 0
        ? ((offsetX + ((hover.x - vbX) / vbW) * renderedW) / canvasSize.w) * 100
        : ((hover.x - vbX) / vbW) * 100
    const py =
      canvasSize.h > 0 && sliceScale > 0
        ? ((offsetY + ((hover.y - vbY) / vbH) * renderedH) / canvasSize.h) * 100
        : ((hover.y - vbY) / vbH) * 100
    const clampedX = Math.max(18, Math.min(82, px))
    const above = py > 34
    return {
      left: `${clampedX}%`,
      top: `${Math.max(10, Math.min(90, py))}%`,
      transform: above ? 'translate(-50%, calc(-100% - 14px))' : 'translate(-50%, 16px)',
    } as const
  }, [hover, canvasSize.w, canvasSize.h, sliceScale, offsetX, offsetY, renderedW, renderedH, vbX, vbY, vbW, vbH])

  const posNode = targetNodeId ? CORRIDOR_NODES[targetNodeId] : null

  // When stationary at a node, orient the 4-way isometric ambulance toward the next hop on the active/preview route
  const displayHeading = useMemo<AmbulanceHeading>(() => {
    if (ambPos.moving || !targetNodeId) return ambPos.heading
    const routePath = activeRoute?.path ?? previewRoute?.path
    if (!routePath) return ambPos.heading
    const idx = routePath.indexOf(targetNodeId)
    if (idx < 0 || idx >= routePath.length - 1) return ambPos.heading
    const curr = CORRIDOR_NODES[targetNodeId]
    const next = CORRIDOR_NODES[routePath[idx + 1]]
    if (!curr || !next) return ambPos.heading
    return headingFromVector(next.x - curr.x, next.y - curr.y, ambPos.heading)
  }, [ambPos.heading, ambPos.moving, targetNodeId, activeRoute?.path, previewRoute?.path])

  return (
    <section
      className={fullBleed ? 'ia-map-stage ia-map-bleed' : 'ia-map-stage'}
      aria-label="Illustrative Mumbai corridor map"
    >
      <style>{SCOPED_CSS}</style>

      <div
        ref={canvasRef}
        className="ia-map-canvas ia-rm-viewport"
        style={{
          background: schematic ? '#F5F5F0' : '#ECEFE9',
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
      >
        {/* Top-left floating status pill */}
        <div className="ia-map-float-tl">
          <span className="ia-map-pill" style={{ fontWeight: 700 }}>
            {v.caseId.toUpperCase()} · {posNode?.label ?? 'Unknown'}
          </span>
          {(closed.length > 0 || trafficMult > 1) && (
            <span
              className={'ia-map-pill' + (closed.length > 0 ? ' is-alert' : '')}
              title={`Illustrative Mumbai corridor · ${trafficStatus} · Simulated local graph`}
            >
              {trafficStatus}
            </span>
          )}
        </div>

        {/* Top-right floating map controls */}
        <div className="ia-map-float-tr">
          <div className="ia-map-float-controls" role="toolbar" aria-label="Map controls">
            <button type="button" className="ia-map-float-btn" onClick={resetView} title="Reset zoom and pan">
              Fit
            </button>
            <button
              type="button"
              className="ia-map-float-btn"
              onClick={focusAmbulance}
              title="Center on simulated ambulance"
              disabled={!posNode}
            >
              Ambulance
            </button>
            <button type="button" className="ia-map-float-btn" onClick={focusRoute} title="Frame active or previewed route">
              Route
            </button>
            <span className="ia-map-float-sep" aria-hidden="true" />
            <button type="button" className="ia-map-float-btn" onClick={() => zoomBy(0.22)} aria-label="Zoom in" title="Zoom in">
              +
            </button>
            <button type="button" className="ia-map-float-btn" onClick={() => zoomBy(-0.22)} aria-label="Zoom out" title="Zoom out">
              −
            </button>
            <span className="ia-map-float-sep" aria-hidden="true" />
            <button
              type="button"
              className={'ia-map-float-btn' + (schematic ? ' is-active' : '')}
              onClick={() => setSchematic((s) => !s)}
              aria-pressed={schematic}
            >
              {schematic ? 'Atlas' : 'Schematic'}
            </button>
            <button
              type="button"
              className={'ia-map-float-btn' + (civicActive ? ' is-active' : '')}
              onClick={() => setShowCivic((c) => !c)}
              aria-pressed={civicActive}
              disabled={schematic}
              title={MUMBAI_CONTEXT_ATTRIBUTION}
            >
              OSM
            </button>
          </div>
        </div>

        <svg
          className="ia-rm-svg"
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={
            'Illustrative Mumbai corridor over simulated directed road graph. ' +
            (activeRoute?.path.map((n) => CORRIDOR_NODES[n]?.label ?? n).join(' to ') ||
              previewRoute?.path.map((n) => CORRIDOR_NODES[n]?.label ?? n).join(' to ') ||
              'No active route')
          }
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <pattern id="ia-rm-grid-minor" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E0E8E4" strokeWidth="0.8" />
            </pattern>
            <pattern id="ia-rm-grid-major" width="120" height="120" patternUnits="userSpaceOnUse">
              <rect width="120" height="120" fill="url(#ia-rm-grid-minor)" />
              <path d="M 120 0 L 0 0 0 120" fill="none" stroke="#CBD7D2" strokeWidth="1.2" />
            </pattern>
            <pattern
              id="ia-rm-flood-hatch"
              width="10"
              height="10"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="10" height="10" fill="rgba(207, 72, 61, 0.16)" />
              <line x1="0" y1="0" x2="0" y2="10" stroke="#CF483D" strokeWidth="3.2" />
            </pattern>
            <pattern
              id="ia-rm-flood-zone-hatch"
              width="12"
              height="12"
              patternTransform="rotate(-35 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="12" height="12" fill="rgba(217, 119, 6, 0.13)" />
              <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(207, 72, 61, 0.34)" strokeWidth="2.2" />
            </pattern>
            <clipPath id="ia-rm-flood-zone-clip">
              <path d="M 358 198 C 368 160, 415 138, 468 138 C 508 138, 536 146, 540 168 C 544 190, 514 212, 470 216 C 420 220, 354 220, 358 198 Z" />
            </clipPath>
            <filter id="ia-rm-soft-shadow" x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="2.5" stdDeviation="2.8" floodColor="#0E2E2D" floodOpacity="0.30" />
            </filter>
            <filter id="ia-rm-pin-alert-shadow" x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="2.2" stdDeviation="2.6" floodColor="#7A1F18" floodOpacity="0.28" />
            </filter>
            <filter id="ia-rm-pill-shadow" x="-20%" y="-40%" width="140%" height="180%">
              <feDropShadow dx="0" dy="1.2" stdDeviation="1.6" floodColor="#0E2E2D" floodOpacity="0.18" />
            </filter>
            <filter id="ia-rm-route-shadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="2" floodColor="#0B5C3D" floodOpacity="0.26" />
            </filter>
          </defs>

          {/* Horizon background */}
          <rect x="-400" y="-300" width="1600" height="1050" fill={schematic ? '#F5F5F0' : '#C8D8D7'} />

          {/* Architectural Ivory Atlas backdrop vs Schematic engineering grid */}
          {schematic ? (
            <g aria-hidden="true">
              <rect x="-400" y="-300" width="1600" height="1050" fill="url(#ia-rm-grid-major)" />
              <rect
                x="14"
                y="14"
                width={MAP_WIDTH - 28}
                height={MAP_HEIGHT - 28}
                fill="none"
                stroke="#C5D3CE"
                strokeWidth="1"
                strokeDasharray="6 6"
              />
            </g>
          ) : (
            <g aria-hidden="true">
              <image
                href={MAP_ASSET_URL}
                x="0"
                y="0"
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                preserveAspectRatio="xMidYMid meet"
                style={{ filter: 'contrast(1.03)' }}
              />
            </g>
          )}

          {/* Subtle Mumbai waterlogging risk context polygon over the low-lying Sion–Kurla corridor */}
          {hasFloodClosure && (
            <g pointerEvents="none" aria-hidden="true">
              <image
                href={FLOOD_WASH_URL}
                x="348"
                y="128"
                width="206"
                height="104"
                preserveAspectRatio="xMidYMid meet"
                clipPath="url(#ia-rm-flood-zone-clip)"
                opacity="0.48"
              />
              <path
                d="M 358 198 C 368 160, 415 138, 468 138 C 508 138, 536 146, 540 168 C 544 190, 514 212, 470 216 C 420 220, 354 220, 358 198 Z"
                fill="url(#ia-rm-flood-zone-hatch)"
                stroke="rgba(207, 72, 61, 0.45)"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
              <g transform="translate(448 206)">
                <rect
                  x="-54"
                  y="-7.5"
                  width="108"
                  height="15"
                  rx="7.5"
                  fill="rgba(255, 247, 237, 0.92)"
                  stroke="rgba(207, 72, 61, 0.42)"
                  strokeWidth="0.9"
                />
                <text
                  y="3"
                  textAnchor="middle"
                  fontSize="8.4"
                  fontWeight="700"
                  letterSpacing="0.03em"
                  fill="#9A3412"
                >
                  Sion–Kurla low zone
                </text>
              </g>
            </g>
          )}

          {/* Static BMC chronic waterlogging reference hotspots (Atlas mode + civic layer) */}
          {civicActive && (
            <g aria-label="BMC chronic waterlogging reference zones">
              {MUMBAI_FLOOD_ZONES.filter(
                (z) => !(hasFloodClosure && z.id === 'MUM_FZ_SION_GANDHI'),
              ).map((z) => (
                <g key={z.id} opacity="0.28">
                  <title>{z.name} · BMC static hotspot</title>
                  <ellipse
                    cx={z.x}
                    cy={z.y}
                    rx={z.rx}
                    ry={z.ry}
                    fill="#D97706"
                    fillOpacity="0.28"
                    stroke="#B7791F"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                  />
                </g>
              ))}
            </g>
          )}

          {/* Subtle watermark attribution on canvas */}
          <g pointerEvents="none" opacity={schematic ? 0.78 : 0.9}>
            <rect
              x="12"
              y={MAP_HEIGHT - 27}
              width={civicActive ? 392 : 252}
              height="18"
              rx="4"
              fill="#F5F5F0"
              opacity="0.9"
            />
            <text x="19" y={MAP_HEIGHT - 14.5} fontSize="9.5" fontWeight="600" fill="#526461">
              {civicActive
                ? 'Illustrative Mumbai corridor · Simulated graph · © OpenStreetMap contributors'
                : 'Illustrative Mumbai corridor · Simulated local graph'}
            </text>
          </g>

          {/* Road edges: deduplicated whisper-quiet hairlines in Atlas mode; all 16 directed lanes in Schematic mode */}
          {[...displayedEdges]
            .sort((a, b) => overlayRank(a.id) - overlayRank(b.id))
            .map((e) => {
              const g = edgeGeoms.get(e.id)
              if (!g) return null
              const isActive = Boolean(activeRoute?.edges.includes(e.id))
              const isPreview = !isActive && Boolean(previewRoute?.edges.includes(e.id))
              const isClosed = closed.includes(e.id)
              const isHovered = hover?.kind === 'edge' && hover.id === e.id
              const isAtlasBg = !schematic && !isActive && !isPreview && !isClosed && !isHovered

              const strokeColor = isClosed
                ? '#CF483D'
                : isActive
                  ? '#0F7A52'
                  : isPreview
                    ? '#5C728A'
                    : isAtlasBg
                      ? '#9FB0AC'
                      : isHovered && !schematic
                        ? '#4B635E'
                        : '#8FA29C'
              const coreWidth = isClosed
                ? 3.8
                : isActive
                  ? 5.4
                  : isPreview
                    ? 3.8
                    : isAtlasBg
                      ? 1.7
                      : isHovered
                        ? 3
                        : 2.5
              const showCasing = schematic || isActive || isPreview || isClosed
              const casingWidth = coreWidth + (isActive ? 4.2 : isPreview ? 3.8 : 3.4)
              const showArrow = schematic || isActive || isPreview || isClosed

              return (
                <g
                  key={e.id}
                  onPointerEnter={() => setHover({ kind: 'edge', id: e.id, x: g.mid.x, y: g.mid.y })}
                  onPointerLeave={() => setHover((h) => (h?.kind === 'edge' && h.id === e.id ? null : h))}
                  style={{ cursor: 'pointer' }}
                >
                  <title>
                    {e.label} ({e.low}–{e.high} min){isClosed ? ` — ${getClosedEdgeLabel(e.id)}` : ''}
                  </title>

                  {/* Wide invisible hit target for easy hovering */}
                  <path d={g.d} fill="none" stroke="transparent" strokeWidth="16" strokeLinecap="round" />

                  {/* Hatched flood / closure ribbon tracing the corridor */}
                  {isClosed && (
                    <path
                      d={g.d}
                      fill="none"
                      stroke="url(#ia-rm-flood-hatch)"
                      strokeWidth="15"
                      strokeLinecap="round"
                      opacity="0.88"
                    />
                  )}

                  {/* Crisp white halo casing only for highlighted routes (and all edges in Schematic mode) */}
                  {showCasing && (
                    <path
                      d={g.d}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={casingWidth}
                      strokeLinecap="round"
                      opacity={isActive || isPreview ? 0.96 : isClosed ? 0.92 : 0.72}
                    />
                  )}

                  {/* Hover soft highlight ring */}
                  {isHovered && !isClosed && (
                    <path
                      d={g.d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={coreWidth + 5}
                      strokeLinecap="round"
                      opacity="0.2"
                    />
                  )}

                  {/* Main corridor stroke */}
                  <path
                    d={g.d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={coreWidth}
                    strokeDasharray={isClosed ? '7 5' : isPreview ? '7 5.5' : undefined}
                    strokeLinecap="round"
                    opacity={isAtlasBg ? 0.52 : 1}
                    filter={isActive && !isClosed ? 'url(#ia-rm-route-shadow)' : undefined}
                  />

                  {/* Animated directional dash pulse on approved active route */}
                  {isActive && !isClosed && (
                    <path
                      d={g.d}
                      fill="none"
                      stroke="#E9F9F1"
                      strokeWidth="2.1"
                      strokeDasharray="6 12"
                      strokeLinecap="round"
                      className="ia-rm-flow"
                      opacity="0.95"
                    />
                  )}

                  {/* Directional chevron (all edges in Schematic; active/preview/closed only in Atlas) */}
                  {showArrow && (
                    <g transform={`translate(${g.chevron.x.toFixed(1)} ${g.chevron.y.toFixed(1)}) rotate(${g.chevronAngle.toFixed(1)})`}>
                      {isClosed ? (
                        <g>
                          <circle r="7.2" fill="#FFFFFF" stroke="#CF483D" strokeWidth="1.6" />
                          <path stroke="#CF483D" strokeWidth="2.2" strokeLinecap="round" d="M-3.3 -3.3L3.3 3.3M-3.3 3.3L3.3 -3.3" />
                        </g>
                      ) : (
                        <path
                          d={isActive ? 'M-4.6 -4.6L5.2 0L-4.6 4.6L-2.2 0Z' : 'M-4.4 -4.4L4.8 0L-4.4 4.4L-2.1 0Z'}
                          fill={isActive ? '#123B3A' : strokeColor}
                          stroke="#FFFFFF"
                          strokeWidth="1.1"
                          strokeLinejoin="round"
                        />
                      )}
                    </g>
                  )}
                </g>
              )
            })}

          {/* Closed / Flooded pill labels positioned cleanly off nodes */}
          {closed.map((id) => {
            const e = visibleEdges.find((x) => x.id === id)
            const g = e ? edgeGeoms.get(id) : null
            if (!e || !g) return null
            const text = getClosedEdgeLabel(id)
            const pw = Math.round((text === 'FLOODED' ? 68 : 62) * uiScale)
            const ph = Math.round(19 * uiScale)
            return (
              <g
                key={'lbl-' + id}
                transform={`translate(${g.pillPos.x.toFixed(1)} ${g.pillPos.y.toFixed(1)})`}
                pointerEvents="none"
                filter="url(#ia-rm-pill-shadow)"
              >
                <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={ph / 2} fill="#CF483D" stroke="#FFFFFF" strokeWidth="1.5" />
                <text y={compactMap ? 4.2 : 3.2} textAnchor="middle" fontSize={compactMap ? 11.4 : 9.2} fontWeight="800" letterSpacing="0.06em" fill="#FFFFFF">
                  {text}
                </text>
              </g>
            )
          })}

          {/* Real OpenStreetMap Mumbai hospital context markers (subordinate, read-only, no live capacity) */}
          {civicActive && (
            <g aria-label="OpenStreetMap Mumbai hospital context locations">
              {MUMBAI_CONTEXT_HOSPITALS.map((h) => {
                const isHov = hover?.kind === 'osm-hospital' && hover.id === h.id
                return (
                  <g
                    key={h.id}
                    transform={`translate(${h.x} ${h.y})`}
                    opacity={isHov ? 1 : 0.68}
                    style={{ cursor: 'help' }}
                    onPointerEnter={() => setHover({ kind: 'osm-hospital', id: h.id, x: h.x, y: h.y })}
                    onPointerLeave={() =>
                      setHover((cur) => (cur?.kind === 'osm-hospital' && cur.id === h.id ? null : cur))
                    }
                  >
                    <title>{`${h.name} · Context only — no live capacity · ${h.sourceRef}`}</title>
                    <circle r="10" fill="transparent" />
                    <circle
                      r={isHov ? 5.6 : 4.6}
                      fill="#FFFFFF"
                      fillOpacity="0.88"
                      stroke="#526461"
                      strokeWidth="1.25"
                    />
                    <path
                      d="M-2.2 0H2.2M0 -2.2V2.2"
                      stroke="#526461"
                      strokeWidth="1.15"
                      strokeLinecap="round"
                    />
                  </g>
                )
              })}
            </g>
          )}

          {/* Device GPS pin + accuracy uncertainty ring (D-02) — distinct from simulated ambulance */}
          {gpsPoint && gpsFix && (
            <g
              transform={`translate(${gpsPoint.x.toFixed(1)} ${gpsPoint.y.toFixed(1)})`}
              onPointerEnter={() => setHover({ kind: 'gps', x: gpsPoint.x, y: gpsPoint.y })}
              onPointerLeave={() => setHover((h) => (h?.kind === 'gps' ? null : h))}
              style={{ cursor: 'pointer' }}
              aria-label={`Device GPS fix ±${gpsFix.accuracy ?? 'unknown'} meters`}
            >
              <circle
                r={gpsRadius}
                fill="rgba(14, 116, 144, 0.14)"
                stroke="#0E7490"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <circle r="11" fill="none" stroke="#0891B2" strokeWidth="2" className="ia-rm-gps-pulse" />
              <circle r="6.5" fill="#0E7490" stroke="#FFFFFF" strokeWidth="2.4" filter="url(#ia-rm-soft-shadow)" />
              <g transform="translate(0 -16)" pointerEvents="none">
                <rect x="-34" y="-9" width="68" height="16" rx="8" fill="#0E7490" stroke="#FFFFFF" strokeWidth="1.2" />
                <text y="2.2" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#FFFFFF">
                  GPS ±{gpsFix.accuracy ?? '?'}m
                </text>
              </g>
            </g>
          )}

          {/* Facility hero pins with inline status + ETA pills; quieter muted junction labels */}
          {visibleNodes.map((n) => {
            const opt = v.decision?.options.find((o) => o.id === n.id)
            const isExcluded = isExcludedOption(opt)
            const isDest = n.id === v.destination
            const isPreview = n.id === previewTarget && !isDest
            const isFacility = isFacilityNode(n.id)
            const isClickable = isFacility && Boolean(onSelectFacility)
            const isHovered = hover?.kind === 'node' && hover.id === n.id
            const ringColor = isExcluded
              ? '#C5392E'
              : isDest
                ? '#0F7A52'
                : opt?.status === 'qualified'
                  ? '#0F7A52'
                  : opt?.status === 'unverified'
                    ? '#B7791F'
                    : opt?.status === 'unavailable'
                      ? '#CF483D'
                      : '#4A605D'

            const badge = isFacility ? getFacilityBadge(opt) : null
            const badgeColor =
              badge?.tone === 'ok'
                ? '#0F7A52'
                : badge?.tone === 'warn'
                  ? '#A16812'
                  : badge?.tone === 'bad'
                    ? '#C5392E'
                    : '#526461'
            const pillText = badge ? `${n.label} · ${badge.text}` : n.label
            const pillW = estimatePillWidth(pillText, uiScale)
            const pillH = compactMap ? 26 : 21
            const rawPillX =
              n.labelOffset.anchor === 'end'
                ? n.labelOffset.dx - pillW
                : n.labelOffset.anchor === 'start'
                  ? n.labelOffset.dx
                  : n.labelOffset.dx - pillW / 2
            const pillX = Math.max(8 - n.x, Math.min(MAP_WIDTH - 8 - pillW - n.x, rawPillX))
            const pillY = n.labelOffset.dy - pillH / 2
            const textX = pillX + pillW / 2
            const pillStroke = isExcluded
              ? '#DF9B95'
              : isDest
                ? '#0F7A52'
                : opt?.status === 'unavailable'
                  ? '#E5B8B4'
                  : opt?.status === 'unverified'
                    ? '#E5CD9A'
                    : '#B8C9C3'

            return (
              <g
                key={n.id}
                transform={`translate(${n.x} ${n.y})`}
                className={isClickable ? 'ia-rm-node-btn' : undefined}
                role={isClickable ? 'button' : undefined}
                tabIndex={isClickable ? 0 : undefined}
                aria-label={
                  isFacility
                    ? `${n.label}, ${formatStatusLabel(opt?.status, opt)}${opt?.latest != null ? `, ETA ${time(opt.earliest)} to ${time(opt.latest)}` : ''}${isClickable ? '. Click to preview.' : ''}`
                    : n.label
                }
                onClick={isClickable ? () => handleFacilityActivate(n.id) : undefined}
                onKeyDown={isClickable ? (e) => handleFacilityKeyDown(e, n.id) : undefined}
                onPointerEnter={() => setHover({ kind: 'node', id: n.id, x: n.x, y: n.y })}
                onPointerLeave={() => setHover((h) => (h?.kind === 'node' && h.id === n.id ? null : h))}
                onFocus={() => setHover({ kind: 'node', id: n.id, x: n.x, y: n.y })}
                onBlur={() => setHover((h) => (h?.kind === 'node' && h.id === n.id ? null : h))}
              >
                {/* Invisible generous hit area for touch/click */}
                <circle r={isFacility ? 24 : 14} fill="transparent" />

                {/* Keyboard focus halo */}
                <circle
                  className="ia-rm-focus-ring"
                  r="25"
                  fill="none"
                  stroke="#123B3A"
                  strokeWidth="2.4"
                  opacity="0"
                />

                {isFacility ? (
                  <>
                    {/* Outer live status ring (r=22..25 clearance guaranteed for all labels) */}
                    {(isDest || isPreview || isHovered || !schematic) && (
                      <circle
                        r={
                          isDest
                            ? compactMap
                              ? 26
                              : 24
                            : compactMap
                              ? 24
                              : 22
                        }
                        fill={
                          isExcluded
                            ? 'rgba(197, 57, 46, 0.14)'
                            : isDest
                              ? 'rgba(15, 122, 82, 0.14)'
                              : isPreview
                                ? 'rgba(92, 114, 138, 0.12)'
                                : schematic
                                  ? 'none'
                                  : 'rgba(255, 255, 255, 0.28)'
                        }
                        stroke={
                          isExcluded
                            ? '#C5392E'
                            : isDest
                              ? '#0F7A52'
                              : isPreview
                                ? '#5C728A'
                                : ringColor
                        }
                        strokeWidth={isDest ? 2.6 : isPreview || isHovered ? 2 : 1.5}
                        strokeDasharray={isPreview ? '4 3' : undefined}
                        opacity={isDest || isPreview || isHovered ? 1 : 0.72}
                      />
                    )}

                    {schematic || !HOSPITAL_SPRITES[n.id] ? (
                      <>
                        <circle
                          r={isDest ? (compactMap ? 18 : 15) : compactMap ? 15.5 : 13}
                          fill={isDest && !isExcluded ? '#0F4D3F' : '#FFFFFF'}
                          stroke={ringColor}
                          strokeWidth="3.3"
                          filter={isExcluded ? 'url(#ia-rm-pin-alert-shadow)' : 'url(#ia-rm-soft-shadow)'}
                        />
                        <text
                          y={compactMap ? 5.2 : 4.2}
                          textAnchor="middle"
                          fontSize={compactMap ? 14.5 : 12}
                          fontWeight="800"
                          fill={isDest && !isExcluded ? '#FFFFFF' : '#263331'}
                          pointerEvents="none"
                        >
                          {n.id}
                        </text>
                      </>
                    ) : (
                      <g pointerEvents="none">
                        <ellipse cx="0" cy="14" rx="19" ry="7.5" fill="#123B3A" opacity="0.2" />
                        <image
                          href={HOSPITAL_SPRITES[n.id]}
                          x="-24"
                          y="-24"
                          width="48"
                          height="48"
                          preserveAspectRatio="xMidYMid meet"
                          opacity={isExcluded ? 0.62 : 0.96}
                        />
                      </g>
                    )}

                    {/* Scannable hospital pill label with inline status + ETA */}
                    <g pointerEvents="none" filter="url(#ia-rm-pill-shadow)">
                      <rect
                        x={pillX}
                        y={pillY}
                        width={pillW}
                        height={pillH}
                        rx={pillH / 2}
                        fill="#FFFFFF"
                        fillOpacity="0.97"
                        stroke={pillStroke}
                        strokeWidth={isDest ? 1.5 : 1.1}
                      />
                      <text
                        x={textX}
                        y={n.labelOffset.dy + (compactMap ? 4.6 : 3.6)}
                        textAnchor="middle"
                        fontSize={compactMap ? 13.2 : 10.4}
                        fontWeight="700"
                        fill="#1F2E2C"
                      >
                        {n.label}
                        {badge && (
                          <>
                            <tspan fill="#94A6A1" fontWeight="600">
                              {' · '}
                            </tspan>
                            <tspan fill={badgeColor} fontWeight="700">
                              {badge.text}
                            </tspan>
                          </>
                        )}
                      </text>
                    </g>
                  </>
                ) : (
                  <>
                    <g opacity={schematic ? 1 : 0.92}>
                      <circle
                        r={schematic ? 7 : 5.5}
                        fill="#FFFFFF"
                        stroke={schematic ? '#4A605D' : '#6F827E'}
                        strokeWidth={schematic ? 2.6 : 2}
                      />
                      <circle r={schematic ? 2.3 : 1.8} fill={schematic ? '#4A605D' : '#6F827E'} />
                    </g>

                    {/* Quiet haloed junction label so hospitals stay the visual heroes */}
                    <text
                      x={n.labelOffset.dx}
                      y={n.labelOffset.dy + (compactMap ? 4.2 : 3.2)}
                      textAnchor={n.labelOffset.anchor}
                      fontSize={compactMap ? 12.6 : 10}
                      fontWeight="600"
                      fill="#5A6D69"
                      stroke="#F5F5F0"
                      strokeWidth="4"
                      strokeLinejoin="round"
                      style={{ paintOrder: 'stroke fill' }}
                      pointerEvents="none"
                    >
                      {n.label}
                    </text>
                  </>
                )}
              </g>
            )
          })}

          {/* Subtle ghost unit badges for secondary active cases in the queue */}
          {Array.from(otherCasesByNode.entries()).map(([nodeId, list]) => {
            const node = CORRIDOR_NODES[nodeId]
            if (!node) return null
            const baseOffset = GHOST_UNIT_OFFSETS[nodeId] ?? { dx: 18, dy: 24 }
            return list.map((c, idx) => {
              const badgeStroke = ['BREACH', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'ROUTE_UNRESOLVED'].includes(c.coverage)
                ? '#CF483D'
                : '#B7791F'
              const label = (c.ambulance || c.caseId).toUpperCase()
              const shortLabel = label.length > 8 ? c.caseId.toUpperCase() : label
              const gw = Math.max(42, Math.ceil(shortLabel.length * 6.0 + 18))
              const gx = Math.max(8, Math.min(MAP_WIDTH - gw - 8, node.x + baseOffset.dx - gw / 2))
              const gy = Math.max(8, Math.min(MAP_HEIGHT - 22, node.y + baseOffset.dy - idx * 17))
              return (
                <g
                  key={'ghost-' + c.caseId}
                  transform={`translate(${gx.toFixed(1)} ${gy.toFixed(1)})`}
                  opacity="0.96"
                  filter="url(#ia-rm-pill-shadow)"
                >
                  <title>
                    {c.caseId.toUpperCase()} ({c.ambulance}) · {c.coverage}
                    {c.destination ? ` → ${c.destination}` : ''}
                  </title>
                  <rect
                    width={gw}
                    height="15"
                    rx="7.5"
                    fill="#FFFBEB"
                    fillOpacity="0.97"
                    stroke={badgeStroke}
                    strokeWidth="1.3"
                  />
                  <circle cx="7.5" cy="7.5" r="2.7" fill={badgeStroke} />
                  <text
                    x={gw / 2 + 4}
                    y="10.4"
                    textAnchor="middle"
                    fontSize="8.6"
                    fontWeight="800"
                    fill="#5C3B09"
                  >
                    {shortLabel}
                  </text>
                </g>
              )
            })
          })}

          {/* 4-direction isometric ambulance sprite with smooth corridor interpolation */}
          {posNode && (
            <g
              transform={`translate(${ambPos.x.toFixed(1)} ${ambPos.y.toFixed(1)})`}
              pointerEvents="none"
              aria-label="Simulated ambulance position"
            >
              {(coverage === 'TIGHT' || coverage === 'BREACH') && (
                <circle
                  r="23"
                  fill={coverage === 'BREACH' ? 'rgba(207, 72, 61, 0.12)' : 'rgba(183, 121, 31, 0.12)'}
                  stroke={coverage === 'BREACH' ? '#CF483D' : '#B7791F'}
                  strokeWidth="2.2"
                  strokeDasharray="4 3"
                />
              )}
              {/* Soft grounded shadow directly under tires */}
              <ellipse cx="0" cy="4" rx="16.5" ry="5.8" fill="#123B3A" opacity="0.24" />
              <image
                href={AMBULANCE_SPRITES[displayHeading]}
                x="-22"
                y="-24"
                width="44"
                height="34"
                preserveAspectRatio="xMidYMid meet"
              />
            </g>
          )}
        </svg>

        {/* Non-destructive D-02 badge when device GPS fix is outside simulated Mumbai coverage */}
        {gpsFix?.mode === 'device' && gpsFix.outsideCoverage && (
          <div
            role="status"
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              maxWidth: 'calc(100% - 20px)',
              background: '#FDF4E3',
              border: '1px solid #D9B468',
              color: '#6B450B',
              borderRadius: 999,
              padding: '4px 11px',
              fontSize: 11.5,
              fontWeight: 650,
              boxShadow: '0 2px 10px rgba(18, 59, 58, 0.12)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>Outside simulated coverage — real fix retained</span>
            {gpsFix.lat != null && gpsFix.lng != null && (
              <span style={{ fontWeight: 500, opacity: 0.85 }}>
                ({gpsFix.lat.toFixed(4)}, {gpsFix.lng.toFixed(4)}
                {gpsFix.accuracy != null ? ` ±${gpsFix.accuracy}m` : ''})
              </span>
            )}
          </div>
        )}

        {/* Dynamic hover/focus tooltip card */}
        {hover && tooltipContent && tooltipStyle && (
          <div
            role="tooltip"
            className="ia-map-tooltip"
            style={tooltipStyle}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 3 }}>
              <strong style={{ fontSize: 12, color: '#123B3A' }}>{tooltipContent.title}</strong>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  padding: '1px 6px',
                  borderRadius: 999,
                  background:
                    tooltipContent.badgeTone === 'ok'
                      ? '#E3F4EC'
                      : tooltipContent.badgeTone === 'warn'
                        ? '#FDF4E3'
                        : tooltipContent.badgeTone === 'bad'
                          ? '#FDECEB'
                          : tooltipContent.badgeTone === 'info'
                            ? '#E0F2F7'
                            : '#E9EFEC',
                  color:
                    tooltipContent.badgeTone === 'ok'
                      ? '#237B57'
                      : tooltipContent.badgeTone === 'warn'
                        ? '#B7791F'
                        : tooltipContent.badgeTone === 'bad'
                          ? '#CF483D'
                          : tooltipContent.badgeTone === 'info'
                            ? '#0E7490'
                            : '#4A605D',
                }}
              >
                {tooltipContent.badge}
              </span>
            </div>
            {tooltipContent.lines.map((line, i) => (
              <div key={i} style={{ color: '#526461' }}>
                {line}
              </div>
            ))}
          </div>
        )}
        {/* Bottom-left floating legend pill */}
        <div className="ia-map-float-bl">
          <div className="ia-map-pill ia-map-float-legend">
            <span>
              <i className="ia-lg-line ia-lg-green" /> Approved
            </span>
            <span>
              <i className="ia-lg-line ia-lg-slate" /> Preview
            </span>
            <span>
              <i className="ia-lg-line ia-lg-red" /> Closed
            </span>
            {gpsPoint && (
              <span>
                <i
                  style={{
                    display: 'inline-block',
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#0E7490',
                    border: '1.5px solid #FFFFFF',
                    boxShadow: '0 0 0 1px #0E7490',
                  }}
                />
                GPS
              </span>
            )}
            <span className="ia-map-legend-pos">
              <i className="ia-lg-dot" /> {posNode?.label ?? '—'} · {time(v.positionAt)}
            </span>
            {otherActiveCases.length > 0 && (
              <span title="Other active incidents in the dispatch queue" style={{ fontWeight: 700, color: 'var(--forest)' }}>
                +{otherActiveCases.length} active
              </span>
            )}
          </div>
        </div>

        {/* Bottom-right floating ETA pill */}
        <div className="ia-map-float-br">
          <div
            className="ia-map-pill ia-map-float-eta"
            title={civicActive ? `Illustrative Mumbai corridor · Simulated graph · ${MUMBAI_CONTEXT_ATTRIBUTION}` : 'Illustrative Mumbai corridor · Simulated local graph'}
          >
            {activeRoute ? (
              <span>{activeRoute.low}–{activeRoute.high} min</span>
            ) : previewRoute ? (
              <span style={{ fontWeight: 600, color: 'var(--slate-ink)' }}>
                Preview {previewRoute.low}–{previewRoute.high} min
              </span>
            ) : (
              <span className="ia-text-bad">Route unresolved</span>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
