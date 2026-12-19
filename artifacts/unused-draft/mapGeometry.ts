export type LatLngTuple = [number, number]

export type GeoNode = {
  id: string
  lat: number
  lng: number
  area: string
  corridor: string
  svgX: number
  svgY: number
}

export type GeoEdge = {
  id: string
  points: LatLngTuple[]
  corridor: string
  svgPath: string
  svgLabelX: number
  svgLabelY: number
}

export const MUMBAI_CENTER: LatLngTuple = [19.0635, 72.881]

export const MUMBAI_BOUNDS: [LatLngTuple, LatLngTuple] = [
  [19.035, 72.855],
  [19.092, 72.908],
]

/**
 * Geographic WGS84 coordinates and offline schematic coordinates
 * strictly keyed to `src/roads.ts` node IDs (`K`, `J`, `L`, `A`, `B`, `C`).
 * These represent real Mumbai corridors (Kurla, BKC, LBS Marg, Sion, Chembur)
 * for visualization only; `src/roads.ts` remains the single routing truth.
 */
export const GEO_NODES: Record<string, GeoNode> = {
  A: {
    id: 'A',
    lat: 19.0664,
    lng: 72.8632,
    area: 'BKC',
    corridor: 'Bandra–Kurla Complex',
    svgX: 118,
    svgY: 118,
  },
  K: {
    id: 'K',
    lat: 19.0658,
    lng: 72.8794,
    area: 'Kurla W',
    corridor: 'Kurla West / CST Rd',
    svgX: 245,
    svgY: 168,
  },
  J: {
    id: 'J',
    lat: 19.0694,
    lng: 72.8886,
    area: 'Kurla Jct',
    corridor: 'SCLR / EEH Junction',
    svgX: 355,
    svgY: 174,
  },
  L: {
    id: 'L',
    lat: 19.0862,
    lng: 72.889,
    area: 'LBS Marg',
    corridor: 'Lal Bahadur Shastri Marg',
    svgX: 392,
    svgY: 58,
  },
  B: {
    id: 'B',
    lat: 19.0402,
    lng: 72.8618,
    area: 'Sion',
    corridor: 'Sion Hospital / EEH',
    svgX: 232,
    svgY: 298,
  },
  C: {
    id: 'C',
    lat: 19.0522,
    lng: 72.9005,
    area: 'Chembur',
    corridor: 'Sion–Trombay Rd',
    svgX: 522,
    svgY: 222,
  },
}

/**
 * Multi-point road polylines along real Mumbai corridors,
 * strictly keyed to the 12 directed edge IDs in `src/roads.ts`.
 */
export const GEO_EDGES: Record<string, GeoEdge> = {
  pickup: {
    id: 'pickup',
    corridor: 'Kurla Station Rd / CST Rd',
    points: [
      [19.0658, 72.8794],
      [19.0666, 72.8825],
      [19.0679, 72.8856],
      [19.0694, 72.8886],
    ],
    svgPath: 'M245 168 Q300 162 355 174',
    svgLabelX: 300,
    svgLabelY: 155,
  },
  express: {
    id: 'express',
    corridor: 'Santacruz–Chembur Link Rd (SCLR)',
    points: [
      [19.0658, 72.8794],
      [19.0674, 72.8842],
      [19.0648, 72.8905],
      [19.0588, 72.8962],
      [19.0522, 72.9005],
    ],
    svgPath: 'M245 168 Q388 124 522 222',
    svgLabelX: 412,
    svgLabelY: 148,
  },
  local: {
    id: 'local',
    corridor: 'BKC–Kurla Link Rd',
    points: [
      [19.0658, 72.8794],
      [19.0654, 72.8745],
      [19.0659, 72.8688],
      [19.0664, 72.8632],
    ],
    svgPath: 'M245 168 Q180 152 118 118',
    svgLabelX: 176,
    svgLabelY: 138,
  },
  flood: {
    id: 'flood',
    corridor: 'Kurla–Chunabhatti Low Road (Mithi)',
    points: [
      [19.0694, 72.8886],
      [19.0608, 72.8832],
      [19.0532, 72.8755],
      [19.0462, 72.8685],
      [19.0402, 72.8618],
    ],
    svgPath: 'M355 174 Q316 250 232 298',
    svgLabelX: 316,
    svgLabelY: 254,
  },
  north: {
    id: 'north',
    corridor: 'LBS Marg Northbound',
    points: [
      [19.0694, 72.8886],
      [19.0748, 72.8882],
      [19.0806, 72.8885],
      [19.0862, 72.889],
    ],
    svgPath: 'M355 174 Q382 114 392 58',
    svgLabelX: 406,
    svgLabelY: 112,
  },
  bypass: {
    id: 'bypass',
    corridor: 'Eastern Express Hwy / Sion Bypass',
    points: [
      [19.0862, 72.889],
      [19.0812, 72.8798],
      [19.0715, 72.8712],
      [19.0568, 72.8654],
      [19.0402, 72.8618],
    ],
    svgPath: 'M392 58 Q292 64 232 298',
    svgLabelX: 274,
    svgLabelY: 118,
  },
  east: {
    id: 'east',
    corridor: 'Eastern Corridor / EEH–Chembur',
    points: [
      [19.0694, 72.8886],
      [19.0642, 72.8935],
      [19.0581, 72.8978],
      [19.0522, 72.9005],
    ],
    svgPath: 'M355 174 Q444 196 522 222',
    svgLabelX: 446,
    svgLabelY: 192,
  },
  west: {
    id: 'west',
    corridor: 'SCLR–BKC Flyover Spur',
    points: [
      [19.0694, 72.8886],
      [19.0706, 72.8812],
      [19.0692, 72.8718],
      [19.0664, 72.8632],
    ],
    svgPath: 'M355 174 Q238 110 118 118',
    svgLabelX: 234,
    svgLabelY: 108,
  },
  'exit-a': {
    id: 'exit-a',
    corridor: 'Bandra–Kurla Rd Eastbound',
    points: [
      [19.0664, 72.8632],
      [19.0642, 72.8715],
      [19.0652, 72.8802],
      [19.0694, 72.8886],
    ],
    svgPath: 'M118 118 Q230 144 355 174',
    svgLabelX: 214,
    svgLabelY: 134,
  },
  'exit-b': {
    id: 'exit-b',
    corridor: 'Sion–Trombay Rd Eastbound',
    points: [
      [19.0402, 72.8618],
      [19.0422, 72.8742],
      [19.0468, 72.8878],
      [19.0522, 72.9005],
    ],
    svgPath: 'M232 298 Q390 296 522 222',
    svgLabelX: 394,
    svgLabelY: 294,
  },
  'exit-c': {
    id: 'exit-c',
    corridor: 'Sion–Trombay Rd Westbound',
    points: [
      [19.0522, 72.9005],
      [19.0496, 72.8868],
      [19.0445, 72.8738],
      [19.0402, 72.8618],
    ],
    svgPath: 'M522 222 Q378 278 232 298',
    svgLabelX: 378,
    svgLabelY: 266,
  },
  across: {
    id: 'across',
    corridor: 'BKC–Sion Mithi Connector',
    points: [
      [19.0402, 72.8618],
      [19.0485, 72.8602],
      [19.0575, 72.8611],
      [19.0664, 72.8632],
    ],
    svgPath: 'M232 298 Q158 214 118 118',
    svgLabelX: 152,
    svgLabelY: 218,
  },
}

export function edgeMidpoint(edgeId: string): LatLngTuple | null {
  const geom = GEO_EDGES[edgeId]
  if (!geom || geom.points.length === 0) return null
  const mid = Math.floor(geom.points.length / 2)
  return geom.points[mid]
}

export type WaterFeature = {
  id: string
  label: string
  kind: 'river' | 'bay'
  points: LatLngTuple[]
  labelPos: LatLngTuple
}

export type NeighborhoodArea = {
  id: string
  label: string
  polygon: LatLngTuple[]
  labelPos: LatLngTuple
}

export type ArterialRoad = {
  id: string
  label: string
  points: LatLngTuple[]
}

/**
 * Built-in vector basemap geometry for Mumbai's central-eastern corridor
 * (Mithi River, Thane Creek, BKC, Mahim, Sion, Kurla, Chembur, arterials)
 * so the Leaflet canvas always renders rich geographic context even before
 * OSM tiles arrive or if tile requests fail.
 */
export const MUMBAI_WATER_FEATURES: WaterFeature[] = [
  {
    id: 'mithi-river',
    label: 'Mithi River',
    kind: 'river',
    points: [
      [19.089, 72.884],
      [19.076, 72.881],
      [19.064, 72.878],
      [19.061, 72.868],
      [19.058, 72.858],
      [19.052, 72.849],
      [19.047, 72.841],
    ],
    labelPos: [19.0565, 72.8565],
  },
  {
    id: 'mahim-bay',
    label: 'Mahim Bay',
    kind: 'bay',
    points: [
      [19.032, 72.832],
      [19.062, 72.832],
      [19.055, 72.843],
      [19.046, 72.843],
      [19.032, 72.840],
    ],
    labelPos: [19.046, 72.837],
  },
  {
    id: 'thane-creek',
    label: 'Thane Creek',
    kind: 'bay',
    points: [
      [19.032, 72.913],
      [19.096, 72.913],
      [19.096, 72.926],
      [19.032, 72.926],
    ],
    labelPos: [19.066, 72.917],
  },
]

export const MUMBAI_NEIGHBORHOODS: NeighborhoodArea[] = [
  {
    id: 'bkc',
    label: 'BKC',
    polygon: [
      [19.060, 72.855],
      [19.073, 72.855],
      [19.073, 72.872],
      [19.060, 72.872],
    ],
    labelPos: [19.071, 72.861],
  },
  {
    id: 'mahim',
    label: 'Mahim',
    polygon: [
      [19.036, 72.843],
      [19.051, 72.843],
      [19.051, 72.857],
      [19.036, 72.857],
    ],
    labelPos: [19.043, 72.850],
  },
  {
    id: 'sion',
    label: 'Sion',
    polygon: [
      [19.033, 72.858],
      [19.048, 72.858],
      [19.048, 72.874],
      [19.033, 72.874],
    ],
    labelPos: [19.0355, 72.8685],
  },
  {
    id: 'kurla',
    label: 'Kurla',
    polygon: [
      [19.062, 72.874],
      [19.079, 72.874],
      [19.079, 72.893],
      [19.062, 72.893],
    ],
    labelPos: [19.0765, 72.881],
  },
  {
    id: 'chembur',
    label: 'Chembur',
    polygon: [
      [19.045, 72.892],
      [19.063, 72.892],
      [19.063, 72.911],
      [19.045, 72.911],
    ],
    labelPos: [19.0595, 72.903],
  },
]

export const MUMBAI_ARTERIALS: ArterialRoad[] = [
  {
    id: 'eeh',
    label: 'Eastern Express Hwy',
    points: [
      [19.032, 72.860],
      [19.045, 72.870],
      [19.069, 72.889],
      [19.091, 72.902],
    ],
  },
  {
    id: 'lbs',
    label: 'LBS Marg',
    points: [
      [19.040, 72.859],
      [19.065, 72.878],
      [19.086, 72.889],
      [19.095, 72.894],
    ],
  },
  {
    id: 'sclr',
    label: 'SCLR',
    points: [
      [19.071, 72.855],
      [19.067, 72.878],
      [19.062, 72.892],
      [19.052, 72.901],
    ],
  },
  {
    id: 'sion-trombay',
    label: 'Sion–Trombay Rd',
    points: [
      [19.040, 72.862],
      [19.046, 72.882],
      [19.052, 72.901],
      [19.055, 72.912],
    ],
  },
  {
    id: 'weh',
    label: 'Western Corridor',
    points: [
      [19.037, 72.843],
      [19.056, 72.849],
      [19.075, 72.855],
      [19.093, 72.858],
    ],
  },
]
