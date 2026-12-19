import { MIN } from './domain.ts'
import type {
  Alert,
  CoverageBand,
  Decision,
  Facility,
  Incident,
  Observation,
  Option,
  SourceTier,
  World,
} from './domain.ts'
import { localProvider } from './roads.ts'
import type { RoutingProvider } from './roads.ts'

// Gross = all reported open slots before local reservations. A synchronized
// net snapshot already excludes all active claims, including our own.
export function effective(w: World, c: Incident, facility: string, obs: Observation) {
  const cases = new Set(
    w.claims
      .filter(
        (q) =>
          q.status === 'active' &&
          q.until >= w.now &&
          q.facility === facility &&
          q.resource === obs.resource,
      )
      .map((q) => q.caseId),
  )
  const own = Number(cases.has(c.id))
  return Math.max(0, obs.count + own - (obs.basis === 'gross' ? cases.size : 0))
}

function assess(
  w: World,
  c: Incident,
  f: Facility,
  provider: RoutingProvider,
  commitment: number | null,
): Option {
  const route = provider.routes(w, c.position, f.id)[0] ?? null
  const earliest = route ? w.now + route.low * MIN : null
  const latest = route ? w.now + route.high * MIN : null
  const failed: string[] = [],
    unknown: string[] = [],
    checked: string[] = []
  if (!route) failed.push('No open route')
  if (c.excluded.includes(f.id)) failed.push('Excluded after refusal or rejection')
  if (!c.needs.length) unknown.push('Crew requirements missing')
  let prepared = w.now
  const horizons: number[] = []
  for (const r of new Set(c.needs)) {
    if (!f.capabilities.includes(r)) {
      failed.push(r + ' capability missing')
      continue
    }
    const obs = f.observations.find((o) => o.resource === r)
    if (
      !obs ||
      obs.observedAt > w.now ||
      obs.freshUntil <= w.now ||
      !Number.isInteger(obs.count) ||
      obs.count < 0
    ) {
      unknown.push(r + (obs ? ' stale or invalid' : ' not reported'))
      continue
    }
    const free = effective(w, c, f.id, obs)
    if (!free) failed.push(r + ' unavailable after reservations')
    else checked.push(r + ' × ' + free + ' · ' + obs.source)
    prepared = Math.max(prepared, obs.preparedAt)
    if (obs.availableThrough == null) unknown.push(r + ' coverage unknown')
    else horizons.push(obs.availableThrough)
  }
  // The desk may explicitly offer the case longer coverage than its public
  // horizon. This does not restore a missing count or stale observation.
  const through = commitment ?? (horizons.length && !unknown.length ? Math.min(...horizons) : null)
  if (through != null && latest != null && through < latest)
    failed.push('Coverage ends before latest arrival')
  const status = failed.length ? 'unavailable' : unknown.length ? 'unverified' : 'qualified'
  const handoff = latest == null ? null : Math.max(latest, prepared) + f.handover * MIN
  return {
    id: f.id,
    name: f.name,
    status,
    route,
    earliest,
    latest,
    handoff,
    through,
    reasons: [...failed, ...unknown, ...checked],
  }
}

function deadlineOf(alert?: Alert) {
  return alert && ['accepted', 'reconfirm', 'expired'].includes(alert.status) ? alert.until : null
}

export const TIGHT_THRESHOLD_MIN = 2

export function arrivalWindow(
  w: World,
  c: Incident,
  options: Option[],
  tightMin = TIGHT_THRESHOLD_MIN,
): Decision['window'] {
  const alert = c.alerts.at(-1)
  const current = options.find((o) => o.id === c.destination)
  const deadline = alert?.facility === current?.id ? deadlineOf(alert) : null
  const margin = deadline != null && current?.latest != null ? (deadline - current.latest) / MIN : null
  const responseDeadline =
    alert && ['sent', 'received', 'reconfirm'].includes(alert.status) ? alert.replyBy : null
  const suggestedThrough =
    current?.latest != null ? Math.max(deadline ?? 0, current.latest + tightMin * MIN) : null
  const minExtensionMin =
    deadline != null && current?.latest != null
      ? Math.max(0, Math.ceil((current.latest - deadline) / MIN))
      : null
  const sourceTier: SourceTier =
    alert?.facility === current?.id && alert && ['accepted', 'reconfirm'].includes(alert.status)
      ? (alert.sourceTier ?? 'desk')
      : current?.status === 'qualified'
        ? 'feed'
        : 'unknown'
  const result = (
    status: Decision['window']['status'],
    coverage: CoverageBand,
    action: string,
    missingReason?: string,
  ): Decision['window'] => ({
    status,
    coverage,
    sourceTier,
    action,
    deadline,
    responseDeadline,
    margin,
    suggestedThrough,
    minExtensionMin,
    ...(missingReason ? { missingReason } : {}),
  })
  if (c.journey === 'handoff' || c.journey === 'cancelled')
    return {
      status: 'unverified',
      coverage: 'UNCONFIRMED',
      sourceTier,
      action: c.journey === 'handoff' ? 'Handoff completed' : 'Journey cancelled',
      deadline,
      responseDeadline: null,
      margin: null,
      suggestedThrough: null,
      minExtensionMin: null,
      missingReason: c.journey === 'handoff' ? 'Journey closed (handed over)' : 'Journey cancelled',
    }
  if (alert?.status === 'withdrawn')
    return result('withdrawn', 'WITHDRAWN', 'Review backup and request operator approval')
  if (alert?.status === 'declined' || alert?.status === 'refused')
    return result('declined', 'DECLINED', 'Review alternatives from the current position')
  if ((current && !current.route) || !options.some((o) => o.route))
    return result('no_route', 'ROUTE_UNRESOLVED', 'Contact dispatch for route support')
  if (alert?.status === 'expired' || (deadline != null && w.now > deadline))
    return result('expired', 'EXPIRED', 'Seek fresh acceptance or approve a backup')
  if (
    alert &&
    (alert.status === 'timeout' ||
      (['sent', 'received', 'reconfirm'].includes(alert.status) && w.now >= alert.replyBy))
  )
    return result(
      'unverified',
      'UNCONFIRMED',
      'Reply overdue. Call the desk and review backup',
      'Desk reply overdue',
    )
  if (alert?.status === 'reconfirm')
    return result('reconfirm', 'BREACH', 'Extension requested. Contact desk and review backup')
  if (alert?.status === 'accepted' && deadline != null && current) {
    if (current.status !== 'qualified' || margin == null || margin < 0)
      return result('reconfirm', 'BREACH', 'Request reconfirmation and review backup')
    const band: CoverageBand = margin <= tightMin ? 'TIGHT' : 'COVERED'
    return result(
      'confirmed',
      band,
      c.journey === 'arrived'
        ? 'Record handoff or refusal'
        : band === 'TIGHT'
          ? 'Tight margin — monitor or request extension'
          : 'Retain approved destination',
    )
  }
  if (current?.status === 'qualified')
    return result(
      'provisional',
      'UNCONFIRMED',
      'Request explicit desk acceptance',
      alert?.status === 'received'
        ? 'Receipt acknowledged; awaiting commitment'
        : alert?.status === 'sent'
          ? 'Pre-alert sent; awaiting desk reply'
          : 'No active commitment',
    )
  if (!current && options.some((o) => o.status === 'qualified'))
    return result(
      'provisional',
      'UNCONFIRMED',
      'Review candidate and send pre-alert',
      'No destination approved yet',
    )
  return result(
    'unverified',
    'UNCONFIRMED',
    'Call to verify resources and escalate to dispatch',
    current?.reasons[0] ?? 'Readiness data missing or stale',
  )
}

const tiers = { qualified: 0, unverified: 1, unavailable: 2 }

export function decide(w: World, c: Incident, provider: RoutingProvider = localProvider): Decision {
  const alert = c.alerts.at(-1)
  const options = w.facilities
    .map((f) =>
      assess(
        w,
        c,
        f,
        provider,
        alert?.facility === f.id && c.destination === f.id && alert.status !== 'expired'
          ? deadlineOf(alert)
          : null,
      ),
    )
    .sort(
      (a, b) =>
        tiers[a.status] - tiers[b.status] ||
        (a.handoff ?? Infinity) - (b.handoff ?? Infinity) ||
        a.id.localeCompare(b.id, 'en'),
    )
  const window = arrivalWindow(w, c, options)
  const closed = c.journey === 'handoff' || c.journey === 'cancelled'
  const qualified = closed ? [] : options.filter((o) => o.status === 'qualified')
  const best = window.status === 'confirmed' ? c.destination : (qualified[0]?.id ?? null)
  const backup = qualified.find((o) => o.id !== (c.destination ?? best))?.id ?? null
  return { options, best, backup, window }
}
