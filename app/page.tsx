'use client'

import { useEffect, useRef, useState } from 'react'
import type { Command, Family, Role } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { cacheView, enqueue, readCache, replay, pendingCount } from '../src/offline.ts'
import { roles, Nav, FamilyPanel, time, roleUrl, type Send } from '../components/shared'
import {
  Coordination,
  Desk,
  DriverWorkspace,
  CrewWorkspace,
  Simulation,
} from '../components/Panels'
import { HomeStory } from '../components/HomeStory'
import { DemoDirector } from '../components/DemoDirector'

export default function Page() {
  const [query, setQuery] = useState<URLSearchParams>()
  useEffect(() => setQuery(new URLSearchParams(location.search)), [])
  if (!query) return <p className="splash">Loading Arrival Window…</p>

  const token = query.get('token')
  const roleParam = query.get('role')
  if (!roleParam && token === null) {
    return <HomeStory />
  }

  const role: Role = roleParam && Object.hasOwn(roles, roleParam) ? (roleParam as Role) : 'dispatch'
  return (
    <Workspace
      role={role}
      id={query.get('caseId') ?? 'aw01'}
      facility={query.get('facility') ?? 'B'}
      token={token}
      initialDirector={query.get('director') === '1'}
      initialSplit={query.get('split') === '1'}
    />
  )
}

function Workspace({
  role,
  id,
  facility,
  token,
  initialDirector,
  initialSplit,
}: {
  role: Role
  id: string
  facility: string
  token: string | null
  initialDirector: boolean
  initialSplit: boolean
}) {
  const mobile = token === null && (role === 'crew' || role === 'driver') ? role : null
  const [v, setView] = useState<View>()
  const [family, setFamily] = useState<Family>()
  const [error, setError] = useState('')
  const [writeError, setWriteError] = useState('')
  const [offline, setOffline] = useState(false)
  const [recovery, setRecovery] = useState('')
  const [pending, setPending] = useState(0)
  const [synced, setSynced] = useState(0)
  const [busy, setBusy] = useState(false)
  const [links, setLinks] = useState<string[]>([])
  const [director, setDirector] = useState(initialDirector)
  const [split, setSplit] = useState(initialSplit)
  const lock = useRef(false)
  const request = useRef(0)
  const refresh = useRef<() => Promise<void>>(async () => {})
  const url =
    '/api' + (token !== null ? '?token=' + encodeURIComponent(token) : roleUrl(role, id, facility))

  // Clear local family link tokens whenever simulation epoch resets
  useEffect(() => {
    setLinks([])
  }, [v?.epoch])

  useEffect(() => {
    let alive = true
    let polling = false
    async function poll() {
      if (!alive) return
      const n = ++request.current
      const stale = () => !alive || request.current !== n
      try {
        if (mobile) {
          try {
            const r = await replay(mobile, id)
            if (stale()) return
            setPending(r.pending)
            setRecovery(
              r.pending
                ? r.pending +
                    ' pending · ' +
                    (r.error ?? 'retrying') +
                    ' · Contact dispatch for conflicts.'
                : '',
            )
          } catch {
            setRecovery('Storage unavailable. Offline reports cannot be saved.')
          }
        }
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(6000) })
        const data = await response.json()
        if (stale()) return
        setOffline(false)
        if (!response.ok) {
          setView(undefined)
          setFamily(undefined)
          setError(token !== null ? 'Tracking link invalid or expired.' : data.error)
          return
        }
        setError('')
        setSynced(Date.now())
        if (token !== null) setFamily(data)
        else {
          setView(data)
          if (mobile)
            await cacheView(data, mobile, id).catch(() =>
              setRecovery('Unable to cache assignment on this device.'),
            )
        }
      } catch {
        if (stale()) return
        setOffline(true)
        if (mobile) {
          try {
            const cache = await readCache(mobile, id)
            if (cache && !stale()) {
              setView((old) => old ?? cache.view)
              setSynced((old) => old || cache.syncedAt)
            }
          } catch {
            setRecovery('Local cache unavailable. Contact dispatch.')
          }
        }
      }
    }
    refresh.current = poll
    async function auto() {
      if (lock.current || polling) return
      polling = true
      try {
        await poll()
      } finally {
        polling = false
      }
    }
    if (mobile && 'serviceWorker' in navigator)
      navigator.serviceWorker.register('/sw.js').catch(() => setRecovery('Offline reload unavailable.'))
    void auto()
    const timer = setInterval(auto, 2000)
    window.addEventListener('online', auto)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('online', auto)
    }
  }, [mobile, id, url, token])

  const send: Send = async (fields) => {
    if (lock.current || !v) return
    lock.current = true
    ++request.current
    setBusy(true)
    setWriteError('')
    const cmd: Command = {
      key: crypto.randomUUID(),
      caseId: id,
      version: v.version,
      epoch: v.epoch,
      role,
      ...fields,
    }
    try {
      if (mobile && (cmd.type === 'position' || cmd.type === 'arrive')) {
        await enqueue(cmd)
        const cnt = await pendingCount(mobile, id)
        setPending(cnt)
        setRecovery(cnt + ' pending · Awaiting server acknowledgement')
      } else {
        if (offline) throw Error('Offline. Contact dispatch and verify before retrying.')
        const response = await fetch('/api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cmd),
          signal: AbortSignal.timeout(9000),
        })
        const data = await response.json()
        if (!response.ok) throw Error(data.error + ' · Review the latest state.')
        if (cmd.type === 'share') setLinks((prev) => ['?token=' + encodeURIComponent(data.token), ...prev])
        if (cmd.type === 'revoke') setLinks([])
        if (cmd.type === 'create' || (cmd.type === 'reset' && id !== 'aw01'))
          location.assign(roleUrl(role, data.caseId))
      }
    } catch (e) {
      setWriteError(e instanceof Error ? e.message : 'Update unconfirmed. Review the latest state.')
    } finally {
      await refresh.current()
      lock.current = false
      setBusy(false)
    }
  }

  if (token !== null) {
    return (
      <FamilyPanel
        f={family ?? null}
        stale={offline}
        error={error || (!family && offline ? 'Tracking offline. Waiting for connection.' : undefined)}
      />
    )
  }

  // Stripped single-task / tablet-first layouts for Driver and Clinical Crew (no admin sidebar)
  if (mobile) {
    return (
      <div className="ia-mobile-root">
        {offline && (
          <p className="ia-notice" role="alert">
            Offline · {v ? 'Last known state only.' : 'No assignment available.'} Contact dispatch.{' '}
            {synced > 0 && 'Last sync ' + time(synced) + ' IST.'}
          </p>
        )}
        {recovery && (
          <p className="ia-notice" role="status">
            {recovery}
          </p>
        )}
        {writeError && (
          <p className="ia-notice" role="alert">
            {writeError} <button onClick={() => setWriteError('')}>Dismiss</button>
          </p>
        )}
        {v ? (
          <fieldset key={v.epoch} className="ia-fieldset" disabled={busy}>
            {role === 'driver' ? (
              <DriverWorkspace v={v} send={send} offline={offline} pending={pending} />
            ) : (
              <CrewWorkspace v={v} send={send} offline={offline} pending={pending} />
            )}
          </fieldset>
        ) : (
          <p className="splash">{error || 'Opening case…'}</p>
        )}
      </div>
    )
  }

  // Operations / workstation layout (Dispatch, Desk, Simulation)
  return (
    <div className="ia-shell">
      <Nav role={role} id={id} destination={v?.destination} />
      <main className="ia-main">
        <header className="ia-topbar">
          <div className="ia-topbar-left">
            <small>Arrival Window / Mumbai</small>
            <h1>{roles[role]}</h1>
          </div>
          <div className="ia-topbar-meta">
            <span>
              {v?.journey ?? '—'} · v{v?.version ?? '—'}
            </span>
            <strong className="ia-clock">SIM {time(v?.now)} IST</strong>
            <span className="ia-chip ia-chip-neutral">Simulated · Local</span>
          </div>
        </header>

        {offline && (
          <p className="ia-notice" role="alert">
            Offline · {v ? 'Last known state only.' : 'No assignment available.'} Contact dispatch.
          </p>
        )}
        {error && (
          <p className="ia-notice" role="alert">
            {error} · <a href={roleUrl(role, 'aw01', facility)}>Return to aw01</a>
          </p>
        )}
        {writeError && (
          <p className="ia-notice" role="alert">
            {writeError} <button onClick={() => setWriteError('')}>Dismiss</button>
          </p>
        )}

        {v ? (
          <fieldset key={v.epoch} className="ia-fieldset" disabled={busy || offline}>
            {role === 'dispatch' ? (
              <Coordination
                v={v}
                send={send}
                links={links}
                onSelectCase={(nextId) => location.assign(roleUrl(role, nextId))}
                onOpenDirector={() => setDirector((d) => !d)}
                split={split}
                onToggleSplit={() => setSplit((s) => !s)}
                onRefresh={() => refresh.current()}
              />
            ) : role === 'desk' ? (
              <Desk
                v={v}
                send={send}
                facility={facility}
                onFacility={(nextFac) => location.assign(roleUrl('desk', id, nextFac))}
              />
            ) : (
              <Simulation v={v} send={send} />
            )}
          </fieldset>
        ) : (
          !error && !offline && <p className="splash">Opening case…</p>
        )}

        {director && (
          <DemoDirector
            v={v}
            caseId={id}
            split={split}
            busyExternal={busy}
            onToggleSplit={() => setSplit((s) => !s)}
            onRefresh={() => refresh.current()}
            onClose={() => setDirector(false)}
          />
        )}
      </main>
    </div>
  )
}
