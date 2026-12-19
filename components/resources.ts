import type { Resource } from '../src/domain.ts'

export type ResourceGroup =
  | 'Specialist teams'
  | 'Admission capacity'
  | 'Imaging'
  | 'Equipment'
  | 'Procedure capabilities'
  | 'Special transport requirements'

export type ResourceMeta = { group: ResourceGroup; label: string; short: string; aliases: string[] }

export const RESOURCE_META: Record<Resource, ResourceMeta> = {
  team: {
    group: 'Specialist teams',
    label: 'Receiving clinical team',
    short: 'ED team',
    aliases: ['doctor', 'physician', 'nurse', 'ed team', 'emergency team', 'staff'],
  },
  cardiology: {
    group: 'Specialist teams',
    label: 'Cardiology team',
    short: 'Cardiology',
    aliases: ['cardiac', 'heart', 'cath lab', 'pci'],
  },
  neurosurgery: {
    group: 'Specialist teams',
    label: 'Neurosurgery team',
    short: 'Neurosurgery',
    aliases: ['neuro', 'brain', 'spine', 'craniotomy'],
  },
  trauma: {
    group: 'Specialist teams',
    label: 'Trauma team',
    short: 'Trauma',
    aliases: ['injury', 'polytrauma', 'surgical trauma'],
  },
  stroke: {
    group: 'Specialist teams',
    label: 'Stroke team',
    short: 'Stroke',
    aliases: ['thrombolysis', 'neurology', 'cva', 'clot'],
  },
  obstetrics: {
    group: 'Specialist teams',
    label: 'Obstetrics team',
    short: 'Obstetrics',
    aliases: ['maternity', 'obgyn', 'labour', 'delivery'],
  },
  paediatrics: {
    group: 'Specialist teams',
    label: 'Paediatrics team',
    short: 'Paediatrics',
    aliases: ['pediatrics', 'child', 'picu', 'infant'],
  },
  burns: {
    group: 'Specialist teams',
    label: 'Burns team',
    short: 'Burns',
    aliases: ['thermal', 'plastic surgery', 'burn unit'],
  },
  slot: {
    group: 'Admission capacity',
    label: 'Bed / admission slot',
    short: 'Admission slot',
    aliases: ['bay', 'bed', 'intake', 'receiving slot', 'er bed'],
  },
  icu: {
    group: 'Admission capacity',
    label: 'ICU bed',
    short: 'ICU bed',
    aliases: ['intensive care', 'critical care', 'high dependency'],
  },
  isolation: {
    group: 'Admission capacity',
    label: 'Isolation room',
    short: 'Isolation',
    aliases: ['negative pressure', 'quarantine', 'airborne', 'infectious'],
  },
  ct: {
    group: 'Imaging',
    label: 'CT scanner',
    short: 'CT',
    aliases: ['computed tomography', 'cat scan', 'head ct'],
  },
  mri: {
    group: 'Imaging',
    label: 'MRI scanner',
    short: 'MRI',
    aliases: ['magnetic resonance', 'imaging'],
  },
  ventilator: {
    group: 'Equipment',
    label: 'Mechanical ventilator',
    short: 'Ventilator',
    aliases: ['vent', 'respirator', 'breathing', 'intubation'],
  },
  oxygen: {
    group: 'Equipment',
    label: 'High-flow oxygen supply',
    short: 'Oxygen',
    aliases: ['o2', 'medical gas', 'piped oxygen'],
  },
  dialysis: {
    group: 'Equipment',
    label: 'Dialysis machine',
    short: 'Dialysis',
    aliases: ['renal', 'hemodialysis', 'crrt', 'kidney'],
  },
  theatre: {
    group: 'Procedure capabilities',
    label: 'Operating theatre',
    short: 'Theatre',
    aliases: ['or', 'operating room', 'surgery', 'surgical suite'],
  },
  blood: {
    group: 'Procedure capabilities',
    label: 'Blood bank / transfusion',
    short: 'Blood bank',
    aliases: ['prbc', 'plasma', 'crossmatch', 'hemorrhage'],
  },
  bariatric: {
    group: 'Special transport requirements',
    label: 'Bariatric care capacity',
    short: 'Bariatric',
    aliases: ['heavy duty', 'high weight', 'obesity'],
  },
  wideBore: {
    group: 'Special transport requirements',
    label: 'Wide-bore CT/MRI scanner',
    short: 'Wide-bore',
    aliases: ['wide bore', 'large gantry', 'bariatric imaging'],
  },
}

export const RESOURCE_GROUPS: ResourceGroup[] = [
  'Specialist teams',
  'Admission capacity',
  'Imaging',
  'Equipment',
  'Procedure capabilities',
  'Special transport requirements',
]

export function resourceLabel(code: Resource | string): string {
  return Object.hasOwn(RESOURCE_META, code) ? RESOURCE_META[code as Resource].label : code
}

export function resourceShort(code: Resource | string): string {
  return Object.hasOwn(RESOURCE_META, code) ? RESOURCE_META[code as Resource].short : code
}

export function formatNeeds(needs?: readonly (Resource | string)[] | null): string {
  if (!needs?.length) return 'None selected'
  return needs.map(resourceShort).join(' · ')
}
