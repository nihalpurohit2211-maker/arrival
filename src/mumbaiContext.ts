export type MumbaiContextHospital = {
  id: string
  name: string
  lat: number
  lng: number
  area: string
  sourceRef: string
  x: number
  y: number
}

export type MumbaiFloodZone = {
  id: string
  name: string
  centroid: [lat: number, lng: number]
  x: number
  y: number
  rx: number
  ry: number
}

export const MUMBAI_CONTEXT_ATTRIBUTION =
  'Hospital locations © OpenStreetMap contributors (ODbL, Overpass 2026-12-04). Flood zones: BMC chronic waterlogging hotspots (static reference). No live capacity data.'

// Real verified OpenStreetMap Mumbai hospital locations (context only — zero live capacity).
// Illustrative (x, y) positions sit inside [60..740, 48..405] in the 800×450 Atlas viewport,
// harmonized to their Mumbai regions while keeping A/B/C/D corridor pins and pills clear.
export const MUMBAI_CONTEXT_HOSPITALS: readonly MumbaiContextHospital[] = [
  {
    id: 'MUM_002',
    name: 'K B Bhabha Municipal General Hospital',
    lat: 19.057384,
    lng: 72.833448,
    area: 'Bandra',
    sourceRef: 'osm:way/665481038',
    x: 146,
    y: 162,
  },
  {
    id: 'MUM_005',
    name: 'Lilavati Hospital and Research Centre',
    lat: 19.050975,
    lng: 72.829167,
    area: 'Bandra',
    sourceRef: 'osm:way/31144296',
    x: 124,
    y: 204,
  },
  {
    id: 'MUM_016',
    name: 'Holy Family Hospital, Mumbai',
    lat: 19.055501,
    lng: 72.827140,
    area: 'Bandra',
    sourceRef: 'osm:way/31213763',
    x: 108,
    y: 174,
  },
  {
    id: 'MUM_003',
    name: 'Lokmanya Tilak Hospital',
    lat: 19.036358,
    lng: 72.859214,
    area: 'Sion',
    sourceRef: 'osm:way/49681498',
    x: 422,
    y: 248,
  },
  {
    id: 'MUM_025',
    name: 'K.J. Somaiya Hospital and Research Centre',
    lat: 19.047085,
    lng: 72.874927,
    area: 'Sion / Chunabhatti',
    sourceRef: 'osm:way/1052052198',
    x: 478,
    y: 230,
  },
  {
    id: 'MUM_008',
    name: 'Rajawadi Hospital',
    lat: 19.078773,
    lng: 72.901365,
    area: 'Ghatkopar',
    sourceRef: 'osm:node/14173965274',
    x: 618,
    y: 92,
  },
  {
    id: 'MUM_007',
    name: 'Shatabdi Hospital',
    lat: 19.049569,
    lng: 72.911128,
    area: 'Chembur / Govandi',
    sourceRef: 'osm:way/411617420',
    x: 688,
    y: 274,
  },
  {
    id: 'MUM_034',
    name: 'Ameeta Patil Nursing Home',
    lat: 19.062225,
    lng: 72.899729,
    area: 'Tilak Nagar',
    sourceRef: 'osm:node/2238635335',
    x: 664,
    y: 218,
  },
  {
    id: 'MUM_013',
    name: 'Gleneagles Hospital Super Speciality',
    lat: 18.999443,
    lng: 72.840501,
    area: 'Parel',
    sourceRef: 'osm:node/5099872961',
    x: 198,
    y: 332,
  },
  {
    id: 'MUM_029',
    name: 'Aseem Orthopaedic Hospital',
    lat: 19.079945,
    lng: 72.854523,
    area: 'Santacruz',
    sourceRef: 'osm:node/7052303296',
    x: 168,
    y: 80,
  },
]

// Static BMC chronic waterlogging reference hotspots (illustrative placement inside 800×450 viewport).
export const MUMBAI_FLOOD_ZONES: readonly MumbaiFloodZone[] = [
  {
    id: 'MUM_FZ_HINDMATA',
    name: 'Hindmata Flyover & Dadar TT',
    centroid: [19.00925, 72.846],
    x: 248,
    y: 296,
    rx: 30,
    ry: 16,
  },
  {
    id: 'MUM_FZ_SION_GANDHI',
    name: "Sion King's Circle / Gandhi Market",
    centroid: [19.0325, 72.85925],
    x: 446,
    y: 222,
    rx: 34,
    ry: 15,
  },
  {
    id: 'MUM_FZ_MILAN_SUBWAY',
    name: 'Milan Subway (Santacruz W)',
    centroid: [19.088, 72.84175],
    x: 170,
    y: 118,
    rx: 28,
    ry: 14,
  },
  {
    id: 'MUM_FZ_ANDHERI_SUBWAY',
    name: 'Andheri Subway',
    centroid: [19.1165, 72.845],
    x: 324,
    y: 52,
    rx: 28,
    ry: 13,
  },
]
