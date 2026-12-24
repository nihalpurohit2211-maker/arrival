import { DatabaseSync } from 'node:sqlite'
import { createHash, createHmac, randomUUID, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MIN, codes } from './domain.ts'
import type { Audit, Command, Incident, World } from './domain.ts'
import { seed } from './seed.ts'
import { apply } from './lifecycle.ts'

type Result = { caseId: string; version: number; token?: string }
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const encode = JSON.stringify
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical)
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(v as Record<string, unknown>).sort())
      out[k] = canonical((v as Record<string, unknown>)[k])
    return out
  }
  return v
}

export class Store {
  private db: DatabaseSync
  private path: string
  private secret?: Buffer

  constructor(path: string) {
    this.path = path
    this.db = new DatabaseSync(path)
    try {
      this.db.exec(
        'PRAGMA busy_timeout=8000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL',
      )
      this.transaction(true, () => {
        const v = this.db.prepare('PRAGMA user_version').get()!.user_version
        if (v === 0) {
          const cwdSql = join(process.cwd(), 'migrations', '001.sql')
          const sqlPath = existsSync(cwdSql) ? cwdSql : new URL('../migrations/001.sql', import.meta.url)
          this.db.exec(readFileSync(sqlPath, 'utf8'))
          this.save({ ...seed(), epoch: randomUUID() })
        } else if (v !== 1) throw Error('UNKNOWN_SCHEMA')
      })
    } catch (e) {
      this.close()
      throw e
    }
  }

  close() {
    this.db.close()
  }

  private transaction<T>(write: boolean, fn: () => T): T {
    this.db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (err) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
      throw err
    }
  }

  private load(): World {
    const row = this.db.prepare('SELECT epoch, now, roads FROM simulation').get()!
    const objects = (table: 'incidents' | 'facilities') =>
      this.db
        .prepare('SELECT data FROM ' + table + ' ORDER BY rowid')
        .all()
        .map((r) => JSON.parse(String(r.data)))
    return {
      epoch: String(row.epoch),
      now: Number(row.now),
      roads: JSON.parse(String(row.roads)),
      cases: objects('incidents'),
      facilities: objects('facilities'),
      claims: this.db
        .prepare('SELECT * FROM claims ORDER BY rowid')
        .all()
        .map((r) => ({ ...r })) as World['claims'],
    }
  }

  snapshot<T>(fn: () => T): T {
    return this.db.isTransaction ? fn() : this.transaction(false, fn)
  }

  read(): World {
    return this.snapshot(() => this.load())
  }

  private save(w: World) {
    this.db
      .prepare('INSERT OR REPLACE INTO simulation VALUES(1,?,?,?)')
      .run(w.epoch!, w.now, encode(w.roads))
    const facility = this.db.prepare(
      'INSERT INTO facilities VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
    )
    for (const f of w.facilities) facility.run(f.id, encode(f))
    const incident = this.db.prepare(
      'INSERT INTO incidents VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data',
    )
    for (const c of w.cases) incident.run(c.id, c.version, encode(c))
    // The fixture is deliberately small. Rebuild the claim projection in this same transaction.
    this.db.exec('DELETE FROM claims')
    const claim = this.db.prepare('INSERT INTO claims VALUES(?,?,?,?,?)')
    for (const v of w.claims) claim.run(v.caseId, v.facility, v.resource, v.until, v.status)
  }

  history(caseId: string): Audit[] {
    return this.db
      .prepare('SELECT at,caseId,version,role,type,reason,key FROM events WHERE caseId=? ORDER BY seq')
      .all(caseId)
      .map((row) => ({ ...row })) as Audit[]
  }

  activeLinkCount(caseId: string, now: number): number {
    const row = this.db
      .prepare('SELECT COUNT(*) as n FROM links WHERE caseId=? AND expires>?')
      .get(caseId, now)
    return Number(row?.n ?? 0)
  }

  // The receipt stores a random nonce. Reproduce the response on retries without logging a bearer token.
  private token(nonce: string) {
    if (!this.secret) {
      if (this.path === ':memory:') this.secret = randomBytes(32)
      else {
        const file = this.path + '.family-secret'
        if (!existsSync(file)) {
          if (this.db.prepare('SELECT 1 FROM receipts WHERE nonce IS NOT NULL LIMIT 1').get())
            throw Error('MISSING_SECRET')
          writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 })
        }
        this.secret = readFileSync(file)
        if (this.secret.length !== 32) throw Error('INVALID_SECRET')
      }
    }
    return createHmac('sha256', this.secret).update(nonce).digest('base64url')
  }

  family(token: string): Incident {
    const row = this.db
      .prepare(
        `SELECT data FROM links
      JOIN incidents ON incidents.id=links.caseId CROSS JOIN simulation
      WHERE hash=? AND expires>simulation.now`,
      )
      .get(digest(token))
    if (!row) throw Error('INVALID_LINK')
    return JSON.parse(String(row.data))
  }

  execute(cmd: Command): Result {
    return this.transaction(true, () => {
      const { key, role, type, caseId } = cmd
      if (!key || !caseId) throw Error('INVALID_COMMAND')
      const fingerprint = digest(encode(canonical(cmd)))
      const receipt = this.db.prepare('SELECT * FROM receipts WHERE key=?').get(key)
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) throw Error('KEY_CONFLICT')
        const result: Result = { caseId: String(receipt.caseId), version: Number(receipt.version) }
        if (receipt.nonce) result.token = this.token(String(receipt.nonce))
        return result
      }
      const w = type === 'reset' ? seed(cmd.scenario) : this.load()
      if (type === 'reset') w.epoch = randomUUID()
      else if (cmd.epoch !== undefined && cmd.epoch !== w.epoch) throw Error('EPOCH_CONFLICT')
      const before = new Map(w.cases.map((c) => [c.id, encode(c)]))
      let c = w.cases.find((x) => x.id === caseId)
      if (type === 'create') {
        if (role !== 'dispatch') throw Error('FORBIDDEN')
        if (c) throw Error('CASE_EXISTS')
        c = {
          ...seed().cases[0]!,
          id: caseId,
          ambulance: 'unit-' + caseId,
          version: 0,
          positionAt: w.now,
          updatedAt: w.now,
        }
        if (cmd.needs) {
          if (
            !Array.isArray(cmd.needs) ||
            !cmd.needs.length ||
            new Set(cmd.needs).size !== cmd.needs.length ||
            cmd.needs.some((n) => !codes.includes(n))
          )
            throw Error('INVALID_NEEDS')
          c.needs = cmd.needs
        }
        w.cases.push(c)
      }
      if (type === 'reset') {
        if (role !== 'simulation') throw Error('FORBIDDEN')
        this.db.exec(
          'DELETE FROM links; DELETE FROM events; DELETE FROM receipts; DELETE FROM claims; DELETE FROM incidents; DELETE FROM facilities;',
        )
        c = w.cases[0]
      }
      if (!c) throw Error('NOT_FOUND')
      if (type !== 'reset' && cmd.version !== c.version) throw Error('VERSION_CONFLICT')
      const messages: { reason: string; type: string; caseId: string }[] = []
      const log = (reason: string, eventType: string = type, target = c!.id) => {
        messages.push({ reason, type: eventType, caseId: target })
      }
      let nonce: string | null = null
      const result: Result = { caseId: c.id, version: c.version }
      switch (type) {
        case 'reset':
          log('Loaded simulated scenario ' + (cmd.scenario ?? 'normal'))
          break
        case 'create':
          log('Opened incident requiring ' + c.needs.join(', '))
          break
        case 'share': {
          if (role !== 'dispatch') throw Error('FORBIDDEN')
          const ttl = cmd.minutes ?? 30
          if (!Number.isInteger(ttl) || ttl < 1 || ttl > 1440) throw Error('INVALID_TTL')
          nonce = randomBytes(32).toString('hex')
          result.token = this.token(nonce)
          this.db
            .prepare('INSERT INTO links VALUES(?,?,?)')
            .run(digest(result.token), caseId, w.now + ttl * MIN)
          log('Issued a family link for ' + ttl + ' simulated minutes')
          break
        }
        case 'revoke':
          if (role !== 'dispatch') throw Error('FORBIDDEN')
          this.db.prepare('DELETE FROM links WHERE caseId=?').run(caseId)
          log('Revoked all family links')
          break
        default:
          apply(w, c, cmd, log)
      }

      const events: Audit[] = []
      if (!messages.length) log(type)
      for (const other of w.cases) {
        const primary = other.id === c.id
        if (
          !primary &&
          !['advance', 'road', 'flood', 'peak', 'readiness'].includes(type) &&
          before.get(other.id) === encode(other)
        )
          continue
        if (type !== 'reset') {
          other.version++
          other.updatedAt = w.now
        }
        const records = messages.filter((m) => m.caseId === other.id)
        if (!primary)
          records.unshift({
            type,
            caseId: other.id,
            reason: 'Shared state changed by ' + type + ' for ' + caseId,
          })
        for (const record of records)
          events.push({ ...record, at: w.now, role, version: other.version, key })
      }
      this.save(w)
      const append = this.db.prepare(
        'INSERT INTO events(at,caseId,version,role,type,reason,key) VALUES(?,?,?,?,?,?,?)',
      )
      for (const e of events) append.run(e.at, e.caseId, e.version, e.role, e.type, e.reason, e.key)
      result.version = c.version
      this.db
        .prepare('INSERT INTO receipts VALUES(?,?,?,?,?)')
        .run(key, fingerprint, result.caseId, result.version, nonce)
      return result
    })
  }
}
