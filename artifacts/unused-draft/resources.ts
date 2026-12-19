import type { Resource } from '../src/domain.ts'

export type ResourceGroup = 'Teams' | 'Capacity' | 'Equipment'
export type ResourceMeta = { group: ResourceGroup; label: string; aliases: string[] }

export const RESOURCE_META: Record<Resource, ResourceMeta> = {
  team: {
    group: 'Teams',
    label: 'Receiving clinical team',
    aliases: ['doctor', 'physician', 'nurse', 'ed team', 'emergency team', 'staff'],
  },
  trauma: {
    group: 'Teams',
    label: 'Trauma team',
    aliases: ['injury', 'polytrauma', 'surgical trauma'],
  },
  cardiology: {
    group: 'Teams',
    label: 'Cardiology team',
    aliases: ['cardiac', 'heart', 'cath lab', 'pci'],
  },
  neurosurgery: {
    group: 'Teams',
    label: 'Neurosurgery team',
    aliases: ['neuro', 'brain', 'spine', 'craniotomy'],
  },
  obstetrics: {
    group: 'Teams',
    label: 'Obstetrics team',
    aliases: ['maternity', 'obgyn', 'labour', 'delivery'],
  },
  paediatrics: {
    group: 'Teams',
    label: 'Paediatrics team',
    aliases: ['pediatrics', 'child', 'picu', 'infant'],
  },
  stroke: {
    group: 'Teams',
    label: 'Stroke team',
    aliases: ['thrombolysis', 'neurology', 'cva', 'clot'],
  },
  burns: {
    group: 'Teams',
    label: 'Burns team',
    aliases: ['thermal', 'plastic surgery', 'burn unit'],
  },
  slot: {
    group: 'Capacity',
    label: 'Bed / admission slot',
    aliases: ['bay', 'bed', 'intake', 'receiving slot', 'er bed'],
  },
  icu: {
    group: 'Capacity',
    label: 'ICU bed',
    aliases: ['intensive care', 'critical care', 'high dependency'],
  },
  theatre: {
    group: 'Capacity',
    label: 'Operating theatre',
    aliases: ['or', 'operating room', 'surgery', 'surgical suite'],
  },
  isolation: {
    group: 'Capacity',
    label: 'Isolation room',
    aliases: ['negative pressure', 'quarantine', 'airborne', 'infectious'],
  },
  bariatric: {
    group: 'Capacity',
    label: 'Bariatric care capacity',
    aliases: ['heavy duty', 'high weight', 'obesity'],
  },
  ventilator: {
    group: 'Equipment',
    label: 'Mechanical ventilator',
    aliases: ['vent', 'respirator', 'breathing', 'intubation'],
  },
  blood: {
    group: 'Equipment',
    label: 'Blood bank / transfusion',
    aliases: ['prbc', 'plasma', 'crossmatch', 'hemorrhage'],
  },
  ct: {
    group: 'Equipment',
    label: 'CT scanner',
    aliases: ['computed tomography', 'cat scan', 'head ct'],
  },
  mri: {
    group: 'Equipment',
    label: 'MRI scanner',
    aliases: ['magnetic resonance', 'imaging'],
  },
  wideBore: {
    group: 'Equipment',
    label: 'Wide-bore CT/MRI (bariatric bore)',
    aliases: ['wide bore', 'large gantry', 'bariatric imaging'],
  },
  oxygen: {
    group: 'Equipment',
    label: 'High-flow oxygen supply',
    aliases: ['o2', 'medical gas', 'piped oxygen'],
  },
  dialysis: {
    group: 'Equipment',
    label: 'Dialysis machine',
    aliases: ['renal', 'hemodialysis', 'crrt', 'kidney'],
  },
}

export const RESOURCE_GROUPS: ResourceGroup[] = ['Teams', 'Capacity', 'Equipment']

export function resourceLabel(code: Resource | string): string {
  return Object.hasOwn(RESOURCE_META, code) ? RESOURCE_META[code as Resource].label : code
}

export function formatNeeds(needs?: readonly (Resource | string)[] | null): string {
  if (!needs?.length) return 'None'
  return needs.map(resourceLabel).join(', ')
}
