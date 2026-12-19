import type {
  Role,
  Incident,
  Alert,
  CoverageBand,
  Decision,
  Audit,
  Claim,
  Facility,
  RoadState,
  Command,
  HandoffException,
  PresetId,
} from './domain.ts'
export type CaseSummary = {
  caseId: string
  ambulance: string
  journey: Incident['journey']
  destination: string | null
  position: string
  coverage: CoverageBand
  windowStatus: Decision['window']['status']
  margin: number | null
  deadline: number | null
  best: string | null
  hasException: boolean
  updatedAt: number
}
export type View = {
  epoch?: string
  role: Role
  now: number
  caseId: string
  version: number
  updatedAt: number
  journey: Incident['journey']
  destination: string | null
  needs?: Incident['needs']
  preset?: PresetId
  handoffException?: HandoffException
  position?: string
  positionAt?: number
  roads?: RoadState
  alert?: Alert | null
  decision?: Decision
  route?: import('./domain.ts').Route | null
  eta?: number[] | null
  history?: Audit[]
  claims?: Claim[]
  facilities?: Facility[]
  caseIds?: string[]
  cases?: CaseSummary[]
  hasFacilityD?: boolean
  activeLinkCount?: number
  warning?: string
}
export const permissions: Record<Role, Command['type'][]> = {
  dispatch: ['approve', 'cancel', 'reconfirm', 'phoneConfirm', 'share', 'revoke', 'create', 'needs'],
  crew: ['position', 'needs', 'arrive', 'handoff'],
  driver: ['position', 'arrive'],
  desk: ['ack', 'accept', 'decline', 'withdraw', 'refuse', 'readiness'],
  simulation: ['travel', 'advance', 'jump', 'road', 'peak', 'flood', 'reset'],
}
