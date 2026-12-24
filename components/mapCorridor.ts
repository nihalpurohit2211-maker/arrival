import type { View } from '../src/view.ts'

export const MAP_WIDTH = 800
export const MAP_HEIGHT = 450
export const MAP_ASSET_URL = '/assets/mumbai-ivory-map-v2.webp'
export const FLOOD_WASH_URL = '/assets/flood-wash.webp'

export type AmbulanceHeading = 'ne' | 'se' | 'sw' | 'nw'

export const AMBULANCE_SPRITES: Record<AmbulanceHeading, string> = {
  ne: '/assets/amb-ne.webp',
  se: '/assets/amb-se.webp',
  sw: '/assets/amb-sw.webp',
  nw: '/assets/amb-nw.webp',
}

export const HOSPITAL_SPRITES: Record<string, string> = {
  A: '/assets/hosp-a.webp',
  B: '/assets/hosp-b.webp',
  C: '/assets/hosp-c.webp',
  D: '/assets/hosp-d.webp',
}

export function headingFromVector(
  dx: number,
  dy: number,
  previous: AmbulanceHeading = 'ne',
): AmbulanceHeading {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 0.5) {
    return previous
  }
  if (dx >= 0) return dy < 0 ? 'ne' : 'se'
  return dy < 0 ? 'nw' : 'sw'
}

// Approximate bounding box matching src/gps.ts for the synthetic Mumbai corridor
export const MUMBAI_BOUNDS = {
  minLat: 18.96,
  maxLat: 19.14,
  minLng: 72.81,
  maxLng: 72.95,
}

export type Point = { x: number; y: number }

export type CorridorNode = {
  id: string
  x: number
  y: number
  label: string
  district: string
  // Offset from node center to the pill label center, tuned to clear r=22 status rings and roads
  labelOffset: { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }
}

// Measured quiet-zone centers (normalized u, v) on the 1600×900 Ivory Atlas v2 relief plate.
// Illustrative alignment only — not surveyed WGS84 geometry.
export const CORRIDOR_NORM = {
  K: { u: 0.218, v: 0.526 },
  J: { u: 0.447, v: 0.45 },
  L: { u: 0.565, v: 0.227 },
  A: { u: 0.305, v: 0.24 },
  B: { u: 0.664, v: 0.361 },
  C: { u: 0.718, v: 0.638 },
  D: { u: 0.347, v: 0.78 },
} as const

// Logical nodes harmonized onto the 16:9 Ivory Atlas v2 architectural backdrop (/assets/mumbai-ivory-map-v2.webp).
// Generous interior margins keep every node, building sprite, and status+ETA pill unclipped inside 800x450 under preserveAspectRatio="xMidYMid meet".
export const CORRIDOR_NODES: Record<string, CorridorNode> = {
  K: {
    id: 'K',
    x: Math.round(CORRIDOR_NORM.K.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.K.v * MAP_HEIGHT),
    label: 'Kurla',
    district: 'West approach',
    labelOffset: { dx: -24, dy: 2, anchor: 'end' },
  },
  J: {
    id: 'J',
    x: Math.round(CORRIDOR_NORM.J.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.J.v * MAP_HEIGHT),
    label: 'Kurla Jct',
    district: 'Arterial interchange',
    labelOffset: { dx: 0, dy: 26, anchor: 'middle' },
  },
  L: {
    id: 'L',
    x: Math.round(CORRIDOR_NORM.L.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.L.v * MAP_HEIGHT),
    label: 'LBS Marg',
    district: 'Northern bypass',
    labelOffset: { dx: 0, dy: -22, anchor: 'middle' },
  },
  A: {
    id: 'A',
    x: Math.round(CORRIDOR_NORM.A.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.A.v * MAP_HEIGHT),
    label: 'A · BKC',
    district: 'Business district',
    labelOffset: { dx: 0, dy: -40, anchor: 'middle' },
  },
  B: {
    id: 'B',
    x: Math.round(CORRIDOR_NORM.B.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.B.v * MAP_HEIGHT),
    label: 'B · Sion',
    district: 'Central-east hub',
    labelOffset: { dx: 32, dy: 2, anchor: 'start' },
  },
  C: {
    id: 'C',
    x: Math.round(CORRIDOR_NORM.C.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.C.v * MAP_HEIGHT),
    label: 'C · Chembur',
    district: 'Southeast corridor',
    labelOffset: { dx: 0, dy: 38, anchor: 'middle' },
  },
  D: {
    id: 'D',
    x: Math.round(CORRIDOR_NORM.D.u * MAP_WIDTH),
    y: Math.round(CORRIDOR_NORM.D.v * MAP_HEIGHT),
    label: 'D · Parel',
    district: 'Specialist hub',
    labelOffset: { dx: 0, dy: 36, anchor: 'middle' },
  },
}

// Bidirectional edge pairs collapsed to a single hairline corridor in Atlas mode.
// Schematic mode keeps all 16 directed edges separated into opposing lanes.
export const BIDIRECTIONAL_PAIRS: ReadonlyArray<readonly [canonical: string, reverse: string]> = [
  ['west', 'exit-a'],
  ['exit-b', 'exit-c'],
  ['parel-b', 'exit-d'],
]

const PAIR_LOOKUP = new Map<string, { canonical: string; sibling: string }>()
for (const [canonical, reverse] of BIDIRECTIONAL_PAIRS) {
  PAIR_LOOKUP.set(canonical, { canonical, sibling: reverse })
  PAIR_LOOKUP.set(reverse, { canonical, sibling: canonical })
}

export function getAtlasPairInfo(edgeId: string): { canonical: string; sibling: string } | null {
  return PAIR_LOOKUP.get(edgeId) ?? null
}

// Signed perpendicular curve offsets (in SVG px) relative to the directed chord from -> to.
// Positive offsets bend to the right of travel; negative bend to the left.
// Chosen so bidirectional lanes separate cleanly and routes trace urban arterial curves.
const EDGE_CURVE_OFFSETS: Record<string, number> = {
  pickup: -10, // K -> J gentle northern sweep across bridge
  express: 54, // K -> C sweeping southern express corridor (above D, below J)
  local: -22, // K -> A graceful western arterial arc
  flood: 10, // J -> B central low-road corridor
  north: -26, // J -> L curved northern bypass climb
  bypass: -24, // L -> B sweeping descent into Sion
  east: -18, // J -> C gentle eastern arterial arc
  west: -18, // J -> A separated lane from exit-a
  'exit-a': -18, // A -> J separated return lane
  'exit-b': 18, // B -> C separated lane from exit-c
  'exit-c': 18, // C -> B separated return lane
  across: 26, // B -> A northern cross-connector below L
  south: 24, // J -> D Eastern Freeway sweep down to Parel
  'parel-b': -18, // B -> D separated diagonal lane
  'exit-d': -18, // D -> B separated return lane
  'parel-c': 26, // C -> D southern cross-corridor arc
}

// Hand-tuned closed/flooded pill offsets from edge midpoint to prevent node/edge collisions.
const STATUS_PILL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  flood: { dx: 0, dy: -22 },
  express: { dx: 12, dy: 20 },
  north: { dx: -44, dy: -8 },
  bypass: { dx: 38, dy: -18 },
  east: { dx: 14, dy: -18 },
  pickup: { dx: 0, dy: -20 },
}

export function isFacilityNode(id: string): boolean {
  return id === 'A' || id === 'B' || id === 'C' || id === 'D'
}

export function shouldShowFacilityD(v: View, previewId?: string | null): boolean {
  return Boolean(
    v.hasFacilityD ||
      v.facilities?.some((f) => f.id === 'D') ||
      v.decision?.options.some((o) => o.id === 'D') ||
      v.destination === 'D' ||
      v.position === 'D' ||
      previewId === 'D',
  )
}

export function sampleQuadBezier(p0: Point, p1: Point, p2: Point, t: number): Point {
  const mt = 1 - t
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  }
}

export function quadBezierAngleDeg(p0: Point, p1: Point, p2: Point, t: number): number {
  const dx = 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x)
  const dy = 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y)
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

export type EdgeGeometry = {
  d: string
  start: Point
  cp: Point
  end: Point
  mid: Point
  midAngle: number
  chevron: Point
  chevronAngle: number
  pillPos: Point
  lengthApprox: number
  normal: Point
  isReversedTo: (from: string, to: string) => boolean
}

export function getEdgeGeometry(
  fromId: string,
  toId: string,
  edgeId: string,
  mode: 'atlas' | 'schematic' = 'schematic',
): EdgeGeometry {
  const a = CORRIDOR_NODES[fromId] ?? { x: 0, y: 0 }
  const b = CORRIDOR_NODES[toId] ?? { x: 0, y: 0 }
  const dx = b.x - a.x
  const dy = b.y - a.y
  const chordLen = Math.hypot(dx, dy) || 1
  const nx = -dy / chordLen
  const ny = dx / chordLen

  // Collapse bidirectional pairs onto a single calm centerline in Atlas mode;
  // keep separated curved lanes in Schematic mode for directed-graph inspection.
  const bend =
    mode === 'atlas' && PAIR_LOOKUP.has(edgeId) ? 0 : (EDGE_CURVE_OFFSETS[edgeId] ?? 0)
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const cp: Point = { x: mx + nx * bend, y: my + ny * bend }

  const start: Point = { x: a.x, y: a.y }
  const end: Point = { x: b.x, y: b.y }
  const mid = sampleQuadBezier(start, cp, end, 0.5)
  const midAngle = quadBezierAngleDeg(start, cp, end, 0.5)
  const chevron = sampleQuadBezier(start, cp, end, 0.52)
  const chevronAngle = quadBezierAngleDeg(start, cp, end, 0.52)

  // Approximate arc length by sampling 8 segments
  let lengthApprox = 0
  let prev = start
  for (let i = 1; i <= 8; i++) {
    const pt = sampleQuadBezier(start, cp, end, i / 8)
    lengthApprox += Math.hypot(pt.x - prev.x, pt.y - prev.y)
    prev = pt
  }

  const customPill = STATUS_PILL_OFFSETS[edgeId]
  const pillPos: Point = customPill
    ? { x: mid.x + customPill.dx, y: mid.y + customPill.dy }
    : { x: mid.x + nx * (bend >= 0 ? 18 : -18), y: mid.y + ny * (bend >= 0 ? 18 : -18) }

  return {
    d: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${cp.x.toFixed(1)} ${cp.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    start,
    cp,
    end,
    mid,
    midAngle,
    chevron,
    chevronAngle,
    pillPos,
    lengthApprox,
    normal: { x: nx, y: ny },
    isReversedTo: (from: string, to: string) => from === toId && to === fromId,
  }
}

export function getClosedEdgeLabel(edgeId: string): 'FLOODED' | 'CLOSED' {
  return edgeId === 'flood' ? 'FLOODED' : 'CLOSED'
}

// Projects real WGS84 lat/lng within MUMBAI_BOUNDS onto the 800x450 SVG viewport.
export function projectGpsToMap(lat: number, lng: number): Point {
  const latSpan = MUMBAI_BOUNDS.maxLat - MUMBAI_BOUNDS.minLat
  const lngSpan = MUMBAI_BOUNDS.maxLng - MUMBAI_BOUNDS.minLng
  const padX = 72
  const padY = 44
  const u = (lng - MUMBAI_BOUNDS.minLng) / lngSpan
  const v = (MUMBAI_BOUNDS.maxLat - lat) / latSpan
  return {
    x: padX + u * (MAP_WIDTH - padX * 2),
    y: padY + v * (MAP_HEIGHT - padY * 2),
  }
}

// Approximate SVG radius for a GPS uncertainty circle in meters across the synthetic Mumbai box.
export function metersToMapRadius(meters: number | null): number {
  if (meters == null || !Number.isFinite(meters) || meters <= 0) return 10
  // ~14.7 km across ~656 drawable px => ~22.4 px per km
  const px = (meters / 1000) * 22.4
  return Math.max(8, Math.min(58, px))
}

export type CameraTarget = { zoom: number; panX: number; panY: number }

export function clampZoom(z: number): number {
  return Math.max(0.9, Math.min(2.6, Number(z.toFixed(2))))
}

export function clampPan(panX: number, panY: number, zoom: number): { x: number; y: number } {
  const maxX = Math.max(120, (MAP_WIDTH - MAP_WIDTH / zoom) / 2 + 120)
  const maxY = Math.max(90, (MAP_HEIGHT - MAP_HEIGHT / zoom) / 2 + 90)
  return {
    x: Math.max(-maxX, Math.min(maxX, panX)),
    y: Math.max(-maxY, Math.min(maxY, panY)),
  }
}

export function computeFocusCamera(nodeIds: string[], pad = 76, maxZoom = 1.68): CameraTarget {
  const pts = nodeIds.map((id) => CORRIDOR_NODES[id]).filter((n): n is CorridorNode => Boolean(n))
  if (pts.length === 0) return { zoom: 1, panX: 0, panY: 0 }
  if (pts.length === 1) {
    const p = pts[0]
    const zoom = 1.55
    const pan = clampPan(p.x - MAP_WIDTH / 2, p.y - MAP_HEIGHT / 2, zoom)
    return { zoom, panX: pan.x, panY: pan.y }
  }
  const minX = Math.min(...pts.map((p) => p.x)) - pad
  const maxX = Math.max(...pts.map((p) => p.x)) + pad
  const minY = Math.min(...pts.map((p) => p.y)) - pad
  const maxY = Math.max(...pts.map((p) => p.y)) + pad
  const spanX = Math.max(120, maxX - minX)
  const spanY = Math.max(100, maxY - minY)
  const zoom = clampZoom(Math.min(maxZoom, MAP_WIDTH / spanX, MAP_HEIGHT / spanY))
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const pan = clampPan(cx - MAP_WIDTH / 2, cy - MAP_HEIGHT / 2, zoom)
  return { zoom, panX: pan.x, panY: pan.y }
}
