export const MIN = 60000,
  START = Date.parse('2026-12-18T17:00:00+05:30')
export const codes = [
  'slot',
  'team',
  'icu',
  'ventilator',
  'trauma',
  'cardiology',
  'neurosurgery',
  'obstetrics',
  'blood',
  'ct',
  'mri',
  'wideBore',
  'paediatrics',
  'oxygen',
  'theatre',
  'dialysis',
  'isolation',
  'stroke',
  'burns',
  'bariatric',
] as const
export type Resource = (typeof codes)[number]
export type Needs = Resource[]
export type Observation = {
  resource: Resource
  count: number
  basis: 'gross' | 'net'
  source: 'simulated' | 'manual'
  observedAt: number
  freshUntil: number
  availableThrough: number | null
  preparedAt: number
  version: number
}
export type Facility = {
  id: string
  name: string
  capabilities: Needs
  observations: Observation[]
  handover: number
}
export type Edge = { id: string; from: string; to: string; low: number; high: number; label: string }
export type RoadState = {
  closed: string[]
  multipliers: Record<string, number>
  peak: boolean
  version: number
}
export type Route = {
  path: string[]
  edges: string[]
  low: number
  high: number
  observedAt: number
  version: number
  source: 'simulated'
}
export type Claim = {
  caseId: string
  facility: string
  resource: Resource
  until: number
  status: 'active' | 'released' | 'consumed'
}
export type CoverageBand =
  | 'COVERED'
  | 'TIGHT'
  | 'BREACH'
  | 'UNCONFIRMED'
  | 'EXPIRED'
  | 'DECLINED'
  | 'WITHDRAWN'
  | 'ROUTE_UNRESOLVED'
export type SourceTier = 'desk' | 'phone' | 'feed' | 'unknown'
export type PresetId =
  | 'standard'
  | 'cardiac'
  | 'stroke'
  | 'trauma'
  | 'gsw'
  | 'obstetric'
  | 'respiratory'
  | 'special'
export const PRESETS: Record<PresetId, { label: string; summary: string; needs: Needs }> = {
  standard: {
    label: 'Standard transfer',
    summary: 'Base slot + receiving team',
    needs: ['slot', 'team'],
  },
  cardiac: {
    label: 'Cardiac emergency',
    summary: 'Cardiology + ICU + oxygen',
    needs: ['slot', 'team', 'cardiology', 'icu', 'oxygen'],
  },
  stroke: {
    label: 'Suspected stroke',
    summary: 'Neurosurgery + CT + stroke unit',
    needs: ['slot', 'team', 'neurosurgery', 'ct', 'stroke'],
  },
  trauma: {
    label: 'Major trauma',
    summary: 'Trauma team + blood + theatre + ICU',
    needs: ['slot', 'team', 'trauma', 'blood', 'theatre', 'icu'],
  },
  gsw: {
    label: 'Gunshot wound (GSW)',
    summary: 'Trauma + blood + theatre + ventilator',
    needs: ['slot', 'team', 'trauma', 'blood', 'theatre', 'ventilator'],
  },
  obstetric: {
    label: 'Obstetric emergency',
    summary: 'Obstetrics + blood + theatre',
    needs: ['slot', 'team', 'obstetrics', 'blood', 'theatre'],
  },
  respiratory: {
    label: 'Respiratory distress',
    summary: 'Ventilator + ICU + oxygen',
    needs: ['slot', 'team', 'ventilator', 'icu', 'oxygen'],
  },
  special: {
    label: 'Special transport',
    summary: 'Bariatric + wide-bore + CT',
    needs: ['slot', 'team', 'bariatric', 'wideBore', 'ct'],
  },
}
export type Alert = {
  id: string
  facility: string
  status:
    | 'sent'
    | 'received'
    | 'accepted'
    | 'reconfirm'
    | 'declined'
    | 'withdrawn'
    | 'timeout'
    | 'expired'
    | 'superseded'
    | 'refused'
    | 'completed'
  sentAt: number
  replyBy: number
  until: number | null
  sourceTier?: 'desk' | 'phone'
  attestation?: { contactRole: string; attestedBy: string; attestedAt: number }
  declineReason?: string
}
export type HandoffException = {
  reason: string
  actor: Role
  at: number
  reviewRequired: boolean
}
export type Incident = {
  id: string
  ambulance: string
  version: number
  needs: Needs
  preset?: PresetId
  position: string
  positionAt: number
  journey: 'open' | 'enroute' | 'arrived' | 'handoff' | 'cancelled'
  destination: string | null
  alerts: Alert[]
  excluded: string[]
  handoffException?: HandoffException
  updatedAt: number
}
export type World = {
  epoch?: string
  now: number
  facilities: Facility[]
  roads: RoadState
  cases: Incident[]
  claims: Claim[]
}
export type Option = {
  id: string
  name: string
  status: 'qualified' | 'unavailable' | 'unverified'
  reasons: string[]
  route: Route | null
  earliest: number | null
  latest: number | null
  handoff: number | null
  through: number | null
}
export type Decision = {
  options: Option[]
  best: string | null
  backup: string | null
  window: {
    status:
      | 'provisional'
      | 'confirmed'
      | 'reconfirm'
      | 'expired'
      | 'withdrawn'
      | 'declined'
      | 'unverified'
      | 'no_route'
    coverage: CoverageBand
    sourceTier: SourceTier
    margin: number | null
    deadline: number | null
    responseDeadline: number | null
    suggestedThrough: number | null
    minExtensionMin: number | null
    missingReason?: string
    action: string
  }
}
export type Role = 'dispatch' | 'crew' | 'driver' | 'desk' | 'simulation'
export type Command = {
  epoch?: string
  key: string
  role: Role
  type:
    | 'create'
    | 'approve'
    | 'ack'
    | 'accept'
    | 'phoneConfirm'
    | 'decline'
    | 'withdraw'
    | 'reconfirm'
    | 'arrive'
    | 'refuse'
    | 'handoff'
    | 'cancel'
    | 'needs'
    | 'position'
    | 'jump'
    | 'readiness'
    | 'travel'
    | 'advance'
    | 'flood'
    | 'road'
    | 'peak'
    | 'reset'
    | 'share'
    | 'revoke'
  caseId: string
  version: number
  facility?: string
  alertId?: string
  until?: number
  needs?: Needs
  preset?: PresetId
  position?: string
  resource?: Resource
  count?: number
  minutes?: number
  edge?: string
  closed?: boolean
  multiplier?: number
  scenario?: string
  contactRole?: string
  reason?: string
}
export type Audit = {
  at: number
  caseId: string
  version: number
  role: Role
  type: string
  reason: string
  key: string
}
export type Family = {
  destination: string | null
  eta: number[] | null
  status: string
  updatedAt: number
}
