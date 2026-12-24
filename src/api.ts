import { codes, PRESETS } from './domain.ts'
import type { Command, Family, Incident, PresetId, Role, World } from './domain.ts'
import { edges, nodes } from './roads.ts'
import { permissions, type CaseSummary, type View } from './view.ts'
import { decide } from './engine.ts'
import type { Store } from './store.ts'

class Problem extends Error {
  status: number
  constructor(status: number, code: string) {
    super(code)
    this.status = status
  }
}
function check(ok: unknown, code: string, status = 400): asserts ok {
  if (!ok) throw new Problem(status, code)
}

const facility = (x: unknown) => typeof x === 'string' && ['A', 'B', 'C', 'D'].includes(x)
const role = (x: unknown): x is Role => typeof x === 'string' && Object.hasOwn(permissions, x)
const caseRef = (x: unknown): x is string => typeof x === 'string' && /^aw[0-9]{2,12}$/.test(x)
const identifier = (x: unknown) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(x)
const integer = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max
const reply = ['facility', 'alertId']
const fields: Record<Command['type'], string[]> = {
  create: ['needs?'],
  approve: ['facility'],
  ack: reply,
  accept: [...reply, 'until'],
  phoneConfirm: ['facility', 'until', 'contactRole?'],
  decline: [...reply, 'reason?'],
  withdraw: reply,
  reconfirm: reply,
  arrive: [],
  refuse: [...reply, 'reason?'],
  handoff: ['reason?'],
  cancel: [],
  needs: ['needs', 'preset?'],
  position: ['position'],
  jump: ['position'],
  readiness: ['facility', 'resource', 'count', 'until?'],
  advance: ['minutes'],
  travel: [],
  flood: [],
  road: ['edge', 'closed?', 'multiplier?'],
  peak: [],
  reset: ['scenario?'],
  share: ['minutes?'],
  revoke: [],
}
export function validateCommand(raw: unknown): Command {
  check(raw && typeof raw === 'object' && !Array.isArray(raw), 'INVALID_BODY')
  const x = raw as Command
  check(role(x.role), 'INVALID_ROLE')
  check(typeof x.type === 'string' && Object.hasOwn(fields, x.type), 'INVALID_ACTION')
  check(permissions[x.role].includes(x.type), 'FORBIDDEN', 403)
  const allowed = ['role', 'caseId', 'version', 'type', 'key', 'epoch?', ...fields[x.type]]
  for (const field of allowed) {
    if (!field.endsWith('?')) check(Object.hasOwn(x, field), 'MISSING_' + field.toUpperCase())
  }
  check(
    Object.keys(x).every((k) => allowed.some((a) => a.replace(/\?$/, '') === k)),
    'UNKNOWN_FIELD',
  )
  check(caseRef(x.caseId), 'INVALID_CASE')
  check(identifier(x.key), 'INVALID_KEY')
  check(integer(x.version, 0), 'INVALID_VERSION')
  if ('epoch' in x) check(identifier(x.epoch), 'INVALID_EPOCH')
  if ('facility' in x) check(facility(x.facility), 'INVALID_FACILITY')
  if ('alertId' in x) check(identifier(x.alertId), 'INVALID_ALERT')
  if ('until' in x) check(integer(x.until, 1, 8640000000000000), 'INVALID_DEADLINE')
  if ('minutes' in x) check(integer(x.minutes, 1, 1440), 'INVALID_MINUTES')
  if ('needs' in x)
    check(
      Array.isArray(x.needs) &&
        x.needs.length > 0 &&
        x.needs.length === new Set(x.needs).size &&
        x.needs.every((n) => codes.includes(n)),
      'INVALID_NEEDS',
    )
  if ('position' in x)
    check(typeof x.position === 'string' && Object.hasOwn(nodes, x.position), 'INVALID_POSITION')
  if ('resource' in x) check(x.resource && codes.includes(x.resource), 'INVALID_RESOURCE')
  if ('count' in x) check(integer(x.count, 0, 10000), 'INVALID_COUNT')
  if ('edge' in x) {
    check(
      edges.some((e) => e.id === x.edge),
      'INVALID_EDGE',
    )
    check('closed' in x || 'multiplier' in x, 'MISSING_ROAD_CHANGE')
    if ('closed' in x) check(typeof x.closed === 'boolean', 'INVALID_CLOSURE')
    if ('multiplier' in x)
      check(
        typeof x.multiplier === 'number' && x.multiplier >= 1 && x.multiplier <= 10,
        'INVALID_MULTIPLIER',
      )
  }
  if ('contactRole' in x)
    check(typeof x.contactRole === 'string' && x.contactRole.trim().length > 0 && x.contactRole.length <= 64, 'INVALID_CONTACT_ROLE')
  if ('reason' in x)
    check(typeof x.reason === 'string' && x.reason.trim().length > 0 && x.reason.length <= 128, 'INVALID_REASON')
  if ('preset' in x)
    check(typeof x.preset === 'string' && Object.hasOwn(PRESETS, x.preset as PresetId), 'INVALID_PRESET')
  if ('scenario' in x)
    check(
      typeof x.scenario === 'string' &&
        ['normal', 'ready', 'missing', 'blocked', 'race', 'specialty', ...Object.keys(PRESETS)].includes(
          x.scenario,
        ),
      'INVALID_SCENARIO',
    )
  return x
}

function estimate(w: World, c: Incident) {
  const decision = decide(w, c)
  const current = decision.options.find((o) => o.id === c.destination)
  const route = current?.route ?? null
  const eta =
    current?.earliest != null && current.latest != null ? [current.earliest, current.latest] : null
  return { decision, route, eta }
}

// Construct new objects at every boundary. Avoid returning the case object on
// any channel, even when fields happen to match the response today.
function familyView(w: World, c: Incident): Family {
  const { eta, decision } = estimate(w, c)
  const stopped = ['declined', 'withdrawn', 'timeout', 'expired', 'refused'].includes(
    c.alerts.at(-1)?.status ?? '',
  )
  const review =
    (c.journey === 'enroute' &&
      (stopped || ['no_route', 'reconfirm', 'unverified'].includes(decision.window.status))) ||
    (c.journey === 'arrived' && stopped)
  return {
    destination: c.destination,
    eta: stopped ? null : eta,
    status: review ? 'under_review' : c.journey,
    updatedAt: c.updatedAt,
  }
}
function getView(url: URL, store: Store): Family | View {
  const q = url.searchParams
  if (q.has('token')) {
    check(q.size === 1, 'INVALID_QUERY')
    const c = store.family(q.get('token')!)
    const w = store.read()
    return familyView(w, c)
  }
  const r = q.get('role'),
    id = q.get('caseId') ?? 'aw01',
    f = q.get('facility')
  check(role(r), 'INVALID_ROLE')
  check(caseRef(id), 'INVALID_CASE')
  check(
    [...q.keys()].every((k) => ['role', 'caseId', 'facility'].includes(k) && q.getAll(k).length === 1),
    'INVALID_QUERY',
  )
  if (r === 'desk') check(facility(f), 'INVALID_FACILITY')
  const w = store.read(),
    c = w.cases.find((x) => x.id === id)
  check(c, 'NOT_FOUND', 404)
  const { decision, route, eta } = estimate(w, c)
  const base = {
    role: r,
    now: w.now,
    caseId: c.id,
    version: c.version,
    epoch: w.epoch,
    updatedAt: c.updatedAt,
    journey: c.journey,
    destination: c.destination,
    ...(c.handoffException ? { handoffException: c.handoffException } : {}),
  }
  if (r === 'desk') {
    const facilityObj = w.facilities.find((s) => s.id === f)
    check(facilityObj, 'FACILITY_NOT_IN_SCENARIO', 404)
    const alert = c.alerts.findLast((a) => a.facility === f) ?? null
    const closedJourney = ['handoff', 'cancelled'].includes(c.journey)
    const live =
      !closedJourney &&
      alert &&
      c.destination === f &&
      ['sent', 'received', 'accepted', 'reconfirm'].includes(alert.status)
    const atDoor = !closedJourney && alert && c.destination === f && c.journey === 'arrived'
    return {
      ...base,
      alert,
      facilities: [facilityObj],
      hasFacilityD: w.facilities.some((s) => s.id === 'D'),
      destination: live || atDoor ? f : null,
      journey: live || atDoor ? c.journey : closedJourney ? c.journey : 'open',
      ...(live ? { needs: c.needs, eta } : {}),
    }
  }
  const hasFacilityD = w.facilities.some((s) => s.id === 'D')
  const nav = {
    ...base,
    position: c.position,
    positionAt: c.positionAt,
    roads: w.roads,
    route,
    eta,
    hasFacilityD,
    warning: decision.window.status === 'confirmed' ? undefined : decision.window.action,
  }
  if (r === 'driver') return nav
  const lastAlert = c.alerts.at(-1)
  if (r === 'crew')
    return {
      ...nav,
      needs: c.needs,
      ...(c.preset ? { preset: c.preset } : {}),
      decision,
      alert: lastAlert
        ? {
            id: lastAlert.id,
            facility: lastAlert.facility,
            status: lastAlert.status,
            sentAt: lastAlert.sentAt,
            replyBy: lastAlert.replyBy,
            until: lastAlert.until,
            ...(lastAlert.sourceTier ? { sourceTier: lastAlert.sourceTier } : {}),
          }
        : null,
    }
  const shared = {
    ...nav,
    decision,
    alert: lastAlert ?? null,
    caseIds: w.cases.map((row) => row.id),
  }
  if (r === 'simulation') return shared
  const riskRank = (row: CaseSummary) => {
    if (row.journey === 'handoff' || row.journey === 'cancelled') return 4
    if (['BREACH', 'WITHDRAWN', 'DECLINED', 'EXPIRED', 'ROUTE_UNRESOLVED'].includes(row.coverage)) return 0
    if (row.coverage === 'TIGHT') return 1
    if (row.coverage === 'UNCONFIRMED') return 2
    return 3
  }
  const cases: CaseSummary[] = w.cases
    .map((row) => {
      const dec = row.id === id ? decision : decide(w, row)
      return {
        caseId: row.id,
        ambulance: row.ambulance,
        journey: row.journey,
        destination: row.destination,
        position: row.position,
        coverage: dec.window.coverage,
        windowStatus: dec.window.status,
        margin: dec.window.margin,
        deadline: dec.window.deadline,
        best: dec.best,
        hasException: Boolean(row.handoffException),
        updatedAt: row.updatedAt,
      }
    })
    .sort(
      (a, b) =>
        riskRank(a) - riskRank(b) ||
        (a.margin ?? Infinity) - (b.margin ?? Infinity) ||
        a.caseId.localeCompare(b.caseId, 'en'),
    )
  return {
    ...shared,
    needs: c.needs,
    ...(c.preset ? { preset: c.preset } : {}),
    facilities: w.facilities,
    claims: w.claims.filter((row) => row.caseId === id),
    history: store.history(id),
    activeLinkCount: store.activeLinkCount(id, w.now),
    cases,
  }
}

function response(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

export async function handle(request: Request, store: Store): Promise<Response> {
  try {
    const url = new URL(request.url)
    if (request.method === 'GET') return response(store.snapshot(() => getView(url, store)))
    check(request.method === 'POST', 'METHOD_NOT_ALLOWED', 405)
    const origin = request.headers.get('origin')
    const host = request.headers.get('host') ?? url.host
    check(
      (!origin || origin === url.protocol + '//' + host) &&
        request.headers.get('sec-fetch-site') !== 'cross-site',
      'ORIGIN_DENIED',
      403,
    )
    check(
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json',
      'JSON_REQUIRED',
      415,
    )
    check(Number(request.headers.get('content-length') ?? 0) <= 16384, 'BODY_TOO_LARGE', 413)
    const text = await request.text()
    check(new TextEncoder().encode(text).length <= 16384, 'BODY_TOO_LARGE', 413)
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      throw new Problem(400, 'INVALID_JSON')
    }
    return response(store.execute(validateCommand(body)))
  } catch (e) {
    if (e instanceof Problem) return response({ error: e.message }, e.status)
    if (e instanceof Error && /^[A-Z_]+$/.test(e.message)) {
      const status =
        e.message === 'FORBIDDEN' ? 403 : ['NOT_FOUND', 'INVALID_LINK'].includes(e.message) ? 404 : 409
      return response({ error: e.message }, status)
    }
    return response({ error: 'INTERNAL_ERROR' }, 500)
  }
}
