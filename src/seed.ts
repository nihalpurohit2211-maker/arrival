import { MIN, PRESETS, START, codes, type PresetId } from './domain.ts'
import type { World, Incident, Facility, Needs } from './domain.ts'
import { edges } from './roads.ts'

function incident(id: string, ambulance: string, preset?: PresetId): Incident {
  return {
    id,
    ambulance,
    version: 1,
    needs: preset ? [...PRESETS[preset].needs] : ['slot', 'team'],
    ...(preset ? { preset } : {}),
    position: 'K',
    positionAt: START,
    journey: 'open',
    destination: null,
    alerts: [],
    excluded: [],
    updatedAt: START,
  }
}

const specialtyScenarios = ['specialty', ...Object.keys(PRESETS)]

export function seed(scenario = 'normal'): World {
  const baseScenarios = ['normal', 'ready', 'missing', 'blocked', 'race']
  if (!baseScenarios.includes(scenario) && !specialtyScenarios.includes(scenario))
    throw new Error('Unknown seed scenario')
  const includeD = specialtyScenarios.includes(scenario)
  const preset = Object.hasOwn(PRESETS, scenario) ? (scenario as PresetId) : undefined
  function site(id: string, name: string, minutes: number, capabilities: Needs): Facility {
    return {
      id,
      name,
      capabilities,
      handover: 2,
      observations:
        scenario === 'missing'
          ? []
          : capabilities.map((resource) => ({
              resource,
              count: id === 'A' && resource === 'slot' && scenario !== 'ready' ? 0 : 1,
              basis: 'gross',
              source: 'simulated',
              observedAt: START,
              freshUntil: START + 30 * MIN,
              availableThrough: START + minutes * MIN,
              preparedAt: START,
              version: 1,
            })),
    }
  }
  return {
    now: START,
    roads: {
      closed: scenario === 'blocked' ? edges.map((e) => e.id) : [],
      multipliers: {},
      peak: false,
      version: 1,
    },
    facilities: [
      site('A', 'A · BKC', 30, ['slot', 'team', 'oxygen', 'ct', 'blood', 'paediatrics']),
      site(
        'B',
        'B · Sion',
        16,
        codes.filter((r) => !['bariatric', 'wideBore', 'burns', 'dialysis', 'stroke'].includes(r)),
      ),
      site(
        'C',
        'C · Chembur',
        25,
        codes.filter((r) => r !== 'neurosurgery'),
      ),
      ...(includeD
        ? [
            site('D', 'D · Parel', 26, [
              'slot',
              'team',
              'icu',
              'ventilator',
              'trauma',
              'neurosurgery',
              'blood',
              'ct',
              'mri',
              'wideBore',
              'oxygen',
              'theatre',
              'stroke',
              'bariatric',
            ]),
          ]
        : []),
    ],
    cases: [
      incident('aw01', 'MH-01', preset),
      ...(scenario === 'race' ? [incident('aw02', 'MH-02')] : []),
    ],
    claims: [],
  }
}
