// Called inside a write transaction. A thrown guard discards the entire working copy.
import { MIN, START, codes } from './domain.ts'
import type { Alert, World, Incident, Command } from './domain.ts'
import { permissions } from './view.ts'
import { decide } from './engine.ts'
import { nodes, edges } from './roads.ts'

function ist(ms: number) {
  return new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hourCycle: 'h23' }) + ' IST'
}
const replyTime = 90_000
function check(value: unknown, error = 'INVALID_TRANSITION'): asserts value {
  if (!value) throw Error(error)
}
function live(a?: Alert) {
  return !!a && ['sent', 'received', 'accepted', 'reconfirm'].includes(a.status)
}
function active(w: World, c: Incident) {
  return w.claims.filter((x) => x.caseId === c.id && x.status === 'active')
}
type Log = (reason: string, type?: string, target?: string) => void
function release(w: World, c: Incident, log: Log) {
  const claims = active(w, c)
  for (const x of claims) x.status = 'released'
  if (claims.length)
    log(
      c.id + ' released ' + claims.map((x) => x.resource).join(', ') + ' at ' + claims[0].facility,
      'release',
    )
}
function request(w: World, c: Incident, log: Log) {
  const facility = c.destination!
  c.alerts.push({
    id: c.id + '-' + (c.alerts.length + 1),
    facility,
    status: 'sent',
    sentAt: w.now,
    replyBy: w.now + replyTime,
    until: null,
  })
  log('Sent ' + facility + ' needs ' + c.needs.join(', ') + ' with a 90 second reply timer', 'sent')
}
function recheck(w: World, c: Incident, log: Log) {
  const a = c.alerts.at(-1)
  if (!a || !live(a)) return
  if (a.until !== null && w.now > a.until) {
    a.status = 'expired'
    log(c.id + ' commitment expired at ' + a.facility, 'expired')
    release(w, c, log)
  } else if (a.status !== 'accepted' && w.now >= a.replyBy) {
    a.status = 'timeout'
    log(c.id + ' no reply from ' + a.facility + '. Contact desk and review backup.', 'timeout')
    release(w, c, log)
  } else if (a.status === 'accepted') {
    const d = decide(w, c)
    if (d.window.status !== 'confirmed') {
      a.status = 'reconfirm'
      a.replyBy = w.now + replyTime
      log(
        c.id +
          ' coverage changed at ' +
          a.facility +
          ' (' +
          d.window.status +
          ', margin ' +
          (d.window.margin ?? 'unknown') +
          '). Requested confirmation. Backup ' +
          (d.backup ?? 'unverified'),
        'reconfirm',
      )
    }
  }
}

export function apply(w: World, c: Incident, cmd: Command, log: Log) {
  const { type, facility, until } = cmd
  check(permissions[cmd.role]?.includes(type), 'FORBIDDEN')
  const a = c.alerts.at(-1)
  const global = ['travel', 'advance', 'road', 'peak', 'flood', 'readiness'].includes(type)
  if (!global) check(!['handoff', 'cancelled'].includes(c.journey))
  const site = w.facilities.find((f) => f.id === facility)
  if ((cmd.role === 'desk' && type !== 'readiness') || type === 'reconfirm') {
    check(
      a &&
        a.id === cmd.alertId &&
        a.facility === facility &&
        facility === c.destination &&
        (live(a) || (type === 'refuse' && c.journey === 'arrived')),
      'STALE_ALERT',
    )
  }
  const before = decide(w, c)
  switch (type) {
    case 'approve': {
      check(site && c.journey !== 'arrived')
      const choice = before.options.find((o) => o.id === facility)
      check(choice?.status === 'qualified', 'NOT_QUALIFIED')
      check(!live(a) || c.destination !== facility, 'ALREADY_ASSIGNED')
      log(
        before.options.map((o) => o.id + ' ' + o.status + ' ' + o.reasons.join(', ')).join(' | '),
        'proposal',
      )
      if (a && live(a)) a.status = 'superseded'
      release(w, c, log)
      if (c.destination && c.destination !== facility)
        log('Operator diverted ' + c.destination + ' to ' + facility, 'diversion')
      c.destination = site.id
      c.journey = 'enroute'
      log(
        'Operator approved ' +
          site.id +
          ' via ' +
          choice.route!.path.join(' → ') +
          '. Ranked first ' +
          before.best,
      )
      request(w, c, log)
      break
    }
    case 'ack':
      check(a?.status === 'sent')
      a.status = 'received'
      log(facility + ' received the alert. No commitment yet.')
      break
    case 'accept': {
      check(c.journey !== 'arrived', 'ALREADY_ARRIVED')
      check(a && site && until && Number.isSafeInteger(until) && until >= w.now, 'INVALID_DEADLINE')
      check(
        a.until === null || until > a.until || (a.status === 'reconfirm' && until === a.until),
        'INVALID_EXTENSION',
      )
      const extension = a.until !== null
      a.status = 'accepted'
      a.sourceTier = 'desk'
      a.until = until
      const d = decide(w, c)
      check(
        d.options.find((o) => o.id === site.id)?.status === 'qualified' &&
          d.window.status === 'confirmed',
        'CAPACITY_OR_COVERAGE',
      )
      const held = active(w, c)
      for (const resource of c.needs) {
        const prior = held.find((x) => x.resource === resource && x.facility === site.id)
        if (prior) prior.until = until
        else w.claims.push({ caseId: c.id, resource, facility: site.id, status: 'active', until })
      }
      log(
        site.id +
          (extension ? ' reconfirmed' : ' accepted') +
          ' through ' +
          ist(until) +
          ' with margin ' +
          d.window.margin,
      )
      log('Reserved ' + c.needs.join(', ') + ' at ' + site.id, 'claim')
      break
    }
    case 'phoneConfirm': {
      check(site && c.journey !== 'arrived')
      check(until && Number.isSafeInteger(until) && until >= w.now, 'INVALID_DEADLINE')
      const contactRole = (cmd.contactRole || 'duty_officer').trim()
      check(contactRole.length > 0, 'MISSING_CONTACT_ROLE')
      const choice = before.options.find((o) => o.id === site.id)
      check(choice && choice.route && !c.excluded.includes(site.id), 'NOT_QUALIFIED')
      for (const r of new Set(c.needs)) check(site.capabilities.includes(r), 'NOT_QUALIFIED')
      if (a && live(a)) a.status = 'superseded'
      release(w, c, log)
      if (c.destination && c.destination !== site.id)
        log('Operator diverted ' + c.destination + ' to ' + site.id, 'diversion')
      c.destination = site.id
      c.journey = 'enroute'
      const phoneAlert: Alert = {
        id: c.id + '-' + (c.alerts.length + 1),
        facility: site.id,
        status: 'accepted',
        sourceTier: 'phone',
        attestation: { contactRole, attestedBy: cmd.role, attestedAt: w.now },
        sentAt: w.now,
        replyBy: w.now + replyTime,
        until,
      }
      c.alerts.push(phoneAlert)
      const d = decide(w, c)
      check(d.window.status === 'confirmed', 'CAPACITY_OR_COVERAGE')
      for (const resource of c.needs) {
        w.claims.push({ caseId: c.id, resource, facility: site.id, status: 'active', until })
      }
      log(
        site.id +
          ' phone-verified (' +
          contactRole +
          ') through ' +
          ist(until) +
          ' with margin ' +
          d.window.margin,
        'phone_confirm',
      )
      log('Reserved ' + c.needs.join(', ') + ' at ' + site.id + ' (phone-verified)', 'claim')
      break
    }
    case 'reconfirm':
      check(a?.status === 'accepted')
      a.status = 'reconfirm'
      a.replyBy = w.now + replyTime
      log('Operator requested an updated commitment from ' + facility)
      break
    case 'refuse':
    case 'withdraw':
    case 'decline': {
      check(a)
      if (type === 'refuse') check(c.journey === 'arrived')
      else {
        check(c.journey === 'enroute')
        if (type === 'decline') check(a.status !== 'accepted')
        else check(a.until !== null)
      }
      const wasExtension = type === 'decline' && a.until !== null
      a.status = type === 'refuse' ? 'refused' : type === 'withdraw' ? 'withdrawn' : 'declined'
      if (cmd.reason) a.declineReason = cmd.reason
      release(w, c, log)
      if (!c.excluded.includes(a.facility)) c.excluded.push(a.facility)
      if (type === 'refuse') {
        c.journey = 'open'
        c.destination = null
      }
      log(
        a.facility +
          ' ' +
          (wasExtension ? 'declined extension' : a.status) +
          (cmd.reason ? ' (' + cmd.reason + ')' : '') +
          ' at ' +
          c.position +
          '. Review alternatives with dispatch.',
        wasExtension ? 'extension_declined' : undefined,
      )
      break
    }
    case 'cancel':
      if (a && live(a)) a.status = 'superseded'
      release(w, c, log)
      c.destination = null
      c.journey = 'cancelled'
      log('Operator cancelled the assignment')
      break
    case 'needs':
      check(c.journey !== 'arrived', 'ALREADY_ARRIVED')
      check(
        cmd.needs?.length &&
          cmd.needs.every((x) => codes.includes(x)) &&
          new Set(cmd.needs).size === cmd.needs.length,
        'INVALID_NEEDS',
      )
      c.needs = cmd.needs
      c.preset = cmd.preset
      log('Requirements revised to ' + c.needs.join(', '))
      if (a && live(a)) {
        a.status = 'superseded'
        release(w, c, log)
        request(w, c, log)
      }
      break
    case 'jump':
      check(c.journey !== 'arrived', 'ALREADY_ARRIVED')
      check(
        cmd.position &&
          Object.hasOwn(nodes, cmd.position) &&
          (!['A', 'B', 'C', 'D'].includes(cmd.position) ||
            w.facilities.some((f) => f.id === cmd.position)),
        'INVALID_POSITION',
      )
      c.position = cmd.position
      c.positionAt = w.now
      log('Lab manual jump to ' + c.position, 'jump')
      break
    case 'position':
      check(
        c.journey !== 'arrived' &&
          cmd.position &&
          (!['A', 'B', 'C', 'D'].includes(cmd.position) ||
            w.facilities.some((f) => f.id === cmd.position)) &&
          edges.some(
            (e) => e.from === c.position && e.to === cmd.position && !w.roads.closed.includes(e.id),
          ),
        'INVALID_POSITION',
      )
      c.position = cmd.position
      c.positionAt = w.now
      log('Crew reports ' + c.position)
      break
    case 'arrive':
      check(c.journey === 'enroute' && c.destination)
      c.position = c.destination
      c.positionAt = w.now
      c.journey = 'arrived'
      log('Crew reports arrival at ' + c.position + '. Await handoff.')
      break
    case 'handoff': {
      check(c.journey === 'arrived')
      const confirmed =
        a?.status === 'accepted' &&
        before.window.status === 'confirmed' &&
        active(w, c).length === c.needs.length
      if (confirmed) {
        for (const x of active(w, c)) {
          const o = w.facilities
            .find((f) => f.id === x.facility)!
            .observations.find((y) => y.resource === x.resource)!
          check(o.count > 0, 'CLAIM_MISMATCH')
          o.count--
          o.version++
          x.status = 'consumed'
        }
        a.status = 'completed'
        c.journey = 'handoff'
        log('Handoff at ' + c.position + '. Consumed ' + c.needs.join(', ') + ' pending new desk census.')
      } else {
        // Care-first handoff exception: never block clinical handoff when digital acceptance is missing/expired.
        const reason = (cmd.reason || 'no_desk_acceptance').trim()
        c.handoffException = {
          reason,
          actor: cmd.role,
          at: w.now,
          reviewRequired: true,
        }
        for (const x of active(w, c)) {
          const o = w.facilities
            .find((f) => f.id === x.facility)
            ?.observations.find((y) => y.resource === x.resource)
          if (o && o.count > 0) {
            o.count--
            o.version++
          }
          x.status = 'consumed'
        }
        c.journey = 'handoff'
        log(
          'Care-first handoff exception at ' +
            c.position +
            ' (' +
            reason +
            '). Flagged for dispatch review.',
          'exception',
        )
      }
      break
    }
    case 'travel': {
      const route = before.options.find((o) => o.id === c.destination)?.route
      check(c.journey === 'enroute' && route && route.edges.length, 'NO_LEG')
      const edge = edges.find((e) => e.id === route.edges[0])!
      const duration = Math.ceil(
        edge.high * (w.roads.peak ? 1.5 : 1) * (w.roads.multipliers[edge.id] ?? 1),
      )
      w.now += duration * MIN
      c.position = edge.to
      c.positionAt = w.now
      log('Simulated ' + edge.label + ' to ' + edge.to + ' in ' + duration + ' min')
      break
    }
    case 'advance':
      check(
        cmd.minutes && cmd.minutes > 0 && cmd.minutes <= 1440 && Number.isSafeInteger(cmd.minutes),
        'INVALID_TIME',
      )
      w.now += cmd.minutes * MIN
      log('Simulation advanced ' + cmd.minutes + ' min')
      break
    case 'road':
    case 'flood': {
      const flood = type === 'flood'
      const id = flood ? 'flood' : cmd.edge
      check(id && edges.some((e) => e.id === id), 'INVALID_ROAD')
      if (flood) {
        check(
          w.now <= START + 4 * MIN &&
            ['K', 'J'].includes(c.position) &&
            !w.roads.closed.includes('flood') &&
            !w.roads.closed.includes('pickup') &&
            !['cancelled', 'handoff'].includes(c.journey),
          'FLOOD_NOT_APPLICABLE',
        )
        w.now = START + 4 * MIN
        c.position = 'J'
        c.positionAt = w.now
      }
      const closed = flood || cmd.closed
      if (closed !== undefined)
        w.roads.closed = w.roads.closed.filter((x) => x !== id).concat(closed ? [id] : [])
      if (cmd.multiplier !== undefined) w.roads.multipliers[id] = cmd.multiplier
      w.roads.version++
      log(
        (flood ? 'Waterlogging at Kurla. Vehicle at J. ' : '') +
          id +
          (w.roads.closed.includes(id) ? ' closed' : ' open ×' + (w.roads.multipliers[id] ?? 1)),
      )
      break
    }
    case 'peak':
      w.roads.peak = !w.roads.peak
      w.roads.version++
      log('Peak traffic ' + (w.roads.peak ? 'on' : 'off'))
      break
    case 'readiness': {
      const { resource, count } = cmd
      check(
        site &&
          resource &&
          site.capabilities.includes(resource) &&
          count !== undefined &&
          Number.isSafeInteger(count) &&
          count >= 0,
        'INVALID_OBSERVATION',
      )
      const prev = site.observations.find((o) => o.resource === resource)
      site.observations = site.observations.filter((o) => o.resource !== resource)
      site.observations.push({
        resource,
        count,
        source: 'manual',
        observedAt: w.now,
        freshUntil: w.now + 30 * MIN,
        availableThrough: until ?? w.now + 30 * MIN,
        preparedAt: w.now,
        version: (prev?.version ?? 0) + 1,
        basis: 'gross',
      })
      log(site.id + ' reported ' + count + ' gross ' + resource)
      break
    }
    default:
      throw Error('INVALID_COMMAND')
  }
  for (const item of global || type === 'handoff' ? w.cases : [c])
    recheck(w, item, (reason, event) => log(reason, event, item.id))
  const after = decide(w, c)
  const latest = (d: typeof after) => d.options.find((o) => o.id === c.destination)?.latest
  const old = latest(before),
    next = latest(after)
  if (
    (c.destination && (old == null) !== (next == null)) ||
    (old && next && Math.abs(old - next) >= 2 * MIN)
  )
    log('Latest arrival ' + (next ? ist(next) : 'unresolved') + ' for ' + c.destination, 'eta')
}
