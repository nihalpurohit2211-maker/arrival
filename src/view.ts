import type {
  Role,
  Incident,
  Alert,
  Decision,
  Audit,
  Claim,
  Facility,
  RoadState,
  Command,
  HandoffException,
  PresetId,
} from './domain.ts'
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
