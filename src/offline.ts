// Client only. All methods open fresh connections so a reload sees the same data.
import type { Command } from './domain.ts'
import type { View } from './view.ts'

type Mobile = 'driver' | 'crew'
type Cache = { view: View; syncedAt: number }
type Item = { originalVersion: number; command: Command }
type State = { cache?: Cache; queue: Item[] }
type Result = { pending: number; error?: string }
const database = 'arrival-window-mobile-v1'

function scope(role: Mobile, id: string) {
  if ((role !== 'crew' && role !== 'driver') || !id) throw Error('INVALID_MOBILE_SCOPE')
  return JSON.stringify([role, id])
}

// Never await a network request inside a storage transaction. Serialize local edits
// across tabs, returning only after transaction commit, including quota failures.
function access<T>(key: string, write: boolean, fn: (s: State) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(database, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('scopes')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('scopes', write ? 'readwrite' : 'readonly')
        const store = tx.objectStore('scopes')
        const read = store.get(key)
        let result: T
        read.onsuccess = () => {
          try {
            const state: State = read.result ?? { queue: [] }
            result = fn(state)
            if (write) store.put(state, key)
          } catch (e) {
            tx.abort()
            reject(e)
          }
        }
        tx.oncomplete = () => resolve(result)
        tx.onabort = () => reject(tx.error ?? Error('STORAGE_ABORT'))
      } catch (e) {
        reject(e)
      } finally {
        db.close()
      }
    }
  })
}

export async function cacheView(view: View, role: Mobile, id: string) {
  const {
    caseId,
    version,
    now,
    updatedAt,
    journey,
    destination,
    epoch,
    position,
    positionAt,
    route,
    eta,
    warning,
    roads,
  } = view
  if (role !== view.role || caseId !== id) throw Error('CACHE_SCOPE_MISMATCH')
  const syncedAt = Date.now()
  await access(scope(role, id), true, (s) => {
    const previous = s.cache?.view
    if (previous && previous.epoch === epoch && previous.version > version) return
    s.cache = {
      syncedAt,
      view: {
        role,
        caseId,
        version,
        now,
        updatedAt,
        journey,
        destination,
        epoch,
        position,
        positionAt,
        route,
        eta,
        warning,
        roads,
      },
    }
  })
}

export async function readCache(role: Mobile, caseId: string): Promise<Cache | null> {
  return access(scope(role, caseId), false, (s) => s.cache ?? null)
}

export async function pendingCount(role: Mobile, caseId: string) {
  return access(scope(role, caseId), false, (s) => s.queue.length)
}

export async function discardHead(role: Mobile, caseId: string): Promise<boolean> {
  return access(scope(role, caseId), true, (s) => {
    if (!s.queue.length) return false
    s.queue.shift()
    return true
  })
}

export async function enqueue(input: Command) {
  const { role, caseId, type, version, epoch, key, position } = input
  if (
    (role !== 'driver' && role !== 'crew') ||
    !key ||
    !epoch ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    (type !== 'position' && type !== 'arrive') ||
    (type === 'position' && !position)
  )
    throw Error('INVALID_OFFLINE_ACTION')
  const command: Command = { role, caseId, type, version, epoch, key }
  if (type === 'position') command.position = position
  await access(scope(role, caseId), true, (s) => {
    const existing = s.queue.find((item) => item.command.key === key)
    if (existing) {
      if (
        existing.originalVersion !== version ||
        existing.command.type !== type ||
        existing.command.epoch !== epoch ||
        existing.command.position !== command.position
      )
        throw Error('KEY_CONFLICT')
      return
    }
    const tail = s.queue.at(-1)
    if (tail) {
      if (epoch !== tail.command.epoch) throw Error('PENDING_PREVIOUS_SIMULATION')
      if (version !== tail.originalVersion && version !== tail.command.version + 1)
        throw Error('REVIEW_PENDING_ACTIONS')
      // A second tap on the same stale checkpoint must not create a self-loop.
      if (tail.command.type === type && tail.command.position === command.position) return
      if (tail.command.type === 'arrive') throw Error('ARRIVAL_PENDING')
      command.version = tail.command.version + 1
    }
    s.queue.push({ originalVersion: version, command })
  })
}

async function drain(key: string, send: typeof fetch): Promise<Result> {
  for (;;) {
    const cmd = await access(key, false, (s) => s.queue[0]?.command)
    if (!cmd) return { pending: 0 }
    let error: string | undefined
    try {
      const response = await send('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cmd),
        signal: AbortSignal.timeout(8000),
      })
      const ack = await response.json().catch(() => null)
      if (!response.ok) error = typeof ack?.error === 'string' ? ack.error : 'HTTP_' + response.status
      else if (ack?.caseId !== cmd.caseId || ack?.version !== cmd.version + 1) error = 'INVALID_ACK'
    } catch {
      error = 'NETWORK_UNAVAILABLE'
    }
    if (error) return { pending: await access(key, false, (s) => s.queue.length), error }

    await access(key, true, (s) => {
      // Another tab might already have delivered this same idempotent request.
      if (s.queue[0]?.command.key === cmd.key) s.queue.shift()
    })
  }
}

const running = new Map<string, Promise<Result>>()
export async function replay(role: Mobile, caseId: string, send: typeof fetch = fetch): Promise<Result> {
  const key = scope(role, caseId)
  const task = running.get(key) ?? drain(key, send).finally(() => running.delete(key))
  running.set(key, task)
  return task
}
