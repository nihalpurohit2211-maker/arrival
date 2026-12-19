import type { Edge, Route, World } from './domain.ts'

// Schematic coordinates. These are neither WGS84 nor a real street network.
export const nodes: Record<string, { x: number; y: number; label: string }> = {
  K: { x: 60, y: 173, label: 'Kurla' },
  J: { x: 235, y: 175, label: 'Kurla Jct' },
  L: { x: 351, y: 54, label: 'LBS Marg' },
  A: { x: 131, y: 55, label: 'A · BKC' },
  B: { x: 510, y: 149, label: 'B · Sion' },
  C: { x: 394, y: 276, label: 'C · Chembur' },
  D: { x: 255, y: 292, label: 'D · Parel' },
}

export const edges: Edge[] = [
  { id: 'pickup', from: 'K', to: 'J', low: 3, high: 4, label: 'Kurla approach' },
  { id: 'express', from: 'K', to: 'C', low: 14, high: 17, label: 'Chembur express link' },
  { id: 'local', from: 'K', to: 'A', low: 5, high: 7, label: 'BKC link' },
  { id: 'flood', from: 'J', to: 'B', low: 7, high: 9, label: 'Kurla low road' },
  { id: 'north', from: 'J', to: 'L', low: 6, high: 7, label: 'LBS Marg' },
  { id: 'bypass', from: 'L', to: 'B', low: 8, high: 10, label: 'Sion bypass' },
  { id: 'east', from: 'J', to: 'C', low: 11, high: 14, label: 'Eastern corridor' },
  { id: 'west', from: 'J', to: 'A', low: 3, high: 5, label: 'BKC spur' },
  { id: 'exit-a', from: 'A', to: 'J', low: 5, high: 6, label: 'BKC exit' },
  { id: 'exit-b', from: 'B', to: 'C', low: 7, high: 9, label: 'Sion–Panvel link' },
  { id: 'exit-c', from: 'C', to: 'B', low: 9, high: 12, label: 'Sion return' },
  { id: 'across', from: 'B', to: 'A', low: 6, high: 7, label: 'BKC connector' },
  { id: 'south', from: 'J', to: 'D', low: 15, high: 20, label: 'Eastern Freeway · Parel' },
  { id: 'parel-b', from: 'B', to: 'D', low: 10, high: 13, label: 'Sion–Parel link' },
  { id: 'parel-c', from: 'C', to: 'D', low: 12, high: 15, label: 'Chembur–Parel link' },
  { id: 'exit-d', from: 'D', to: 'B', low: 10, high: 13, label: 'Parel–Sion return' },
]

export interface RoutingProvider {
  routes(world: World, from: string, to: string): Route[]
}

function order(a: Route, b: Route) {
  return a.high - b.high || a.low - b.low || a.edges.join('/').localeCompare(b.edges.join('/'), 'en')
}

// Dijkstra with a sorted frontier for the small fixture graph. Cost is a
// lexicographic pair, so no weight trades a later upper bound for a faster low.
function shortest(w: World, from: string, to: string, skip?: string): Route | undefined {
  if (!Object.hasOwn(nodes, from) || !Object.hasOwn(nodes, to)) return
  const queue: Route[] = [
    {
      path: [from],
      edges: [],
      low: 0,
      high: 0,
      observedAt: w.now,
      version: w.roads.version,
      source: 'simulated',
    },
  ]
  const visited = new Set<string>()
  while (queue.length) {
    const current = queue.sort(order).shift()!
    const here = current.path.at(-1)!
    if (here === to) return current
    if (visited.has(here)) continue
    visited.add(here)
    for (const e of edges) {
      if (
        e.from !== here ||
        visited.has(e.to) ||
        e.id === skip ||
        w.roads.closed.includes(e.id) ||
        (!w.facilities.some((f) => f.id === 'D') && (e.to === 'D' || e.from === 'D'))
      )
        continue
      const scale = (w.roads.peak ? 1.5 : 1) * (w.roads.multipliers[e.id] ?? 1)
      if (!Number.isFinite(scale) || scale <= 0) continue
      queue.push({
        ...current,
        path: [...current.path, e.to],
        edges: [...current.edges, e.id],
        low: current.low + Math.ceil(e.low * scale),
        high: current.high + Math.ceil(e.high * scale),
      })
    }
  }
}

export function routes(w: World, from: string, to: string): Route[] {
  const first = shortest(w, from, to)
  if (!first) return []
  // Any distinct loop-free route must omit at least one edge of the optimum.
  const second = first.edges
    .map((id) => shortest(w, from, to, id))
    .filter((r): r is Route => !!r)
    .sort(order)[0]
  return second ? [first, second] : [first]
}
export const localProvider: RoutingProvider = { routes }
