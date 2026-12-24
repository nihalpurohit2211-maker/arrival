'use client'

import { useEffect, useRef, useState } from 'react'
import type { Command, Family, Role } from '../src/domain.ts'
import type { View } from '../src/view.ts'
import { cacheView, enqueue, readCache, replay, pendingCount } from '../src/offline.ts'
import { roles, JOURNEY_LABELS, Nav, FamilyPanel, time, roleUrl, type Send } from '../components/shared'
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
  const navigate = (nextRole: Role, nextId: string, nextFacility?: string) => {
    const nextSearch = roleUrl(nextRole, nextId, nextFacility)
    window.history.replaceState(null, '', nextSearch)
    setQuery(new URLSearchParams(nextSearch))
  }
  return (
    <Workspace
      role={role}
      id={query.get('caseId') ?? 'aw01'}
      facility={query.get('facility') ?? 'B'}
      token={token}
      initialDirector={query.get('director') === '1'}
      initialSplit={query.get('split') === '1'}
      onNavigate={navigate}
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
  onNavigate,
}: {
  role: Role
  id: string
  facility: string
  token: string | null
  initialDirector: boolean
  initialSplit: boolean
  onNavigate: (nextRole: Role, nextId: string, nextFacility?: string) => void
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
    let terminal = false
    let timer: ReturnType<typeof setInterval> | undefined
    async function poll() {
      if (!alive || terminal) return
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
        const contentType = response.headers.get('content-type') ?? ''
        const isJson = contentType.includes('application/json')
        if (!isJson) {
          if (stale()) return
          setOffline(false)
          setError(`Server returned an unexpected response (HTTP ${response.status}).`)
          return
        }
        const data = await response.json()
        if (stale()) return
        setOffline(false)
        if (!response.ok) {
          setView(undefined)
          setFamily(undefined)
          setError(
            token !== null
              ? 'Tracking link invalid or expired.'
              : data?.error || `Request failed (HTTP ${response.status}).`,
          )
          if (token !== null && (response.status === 404 || response.status === 403)) {
            terminal = true
            if (timer) clearInterval(timer)
          }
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
      if (lock.current || polling || terminal) return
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
    timer = setInterval(auto, 2000)
    window.addEventListener('online', auto)
    return () => {
      alive = false
      if (timer) clearInterval(timer)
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
        const contentType = response.headers.get('content-type') ?? ''
        const data = contentType.includes('application/json') ? await response.json() : null
        if (!response.ok) {
          throw Error(
            (data?.error ?? `Server error (HTTP ${response.status})`) + ' · Review the latest state.',
          )
        }
        if (cmd.type === 'share') setLinks((prev) => ['?token=' + encodeURIComponent(data.token), ...prev])
        if (cmd.type === 'revoke') setLinks([])
        if (cmd.type === 'create' || (cmd.type === 'reset' && id !== 'aw01'))
          onNavigate(role, data.caseId)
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
            {v && (
              <>
                <span>
                  {JOURNEY_LABELS[v.journey] ?? v.journey} · v{v.version}
                </span>
                <strong className="ia-clock">SIM {time(v.now)} IST</strong>
              </>
            )}
            <span className="ia-chip ia-chip-neutral">Simulated · Local</span>
          </div>
        </header>

        {offline && (
          <p className="ia-notice" role="alert">
            Offline · {v ? 'Last known state only.' : 'No assignment available.'} Contact dispatch.
          </p>
        )}
        {error && !v ? (
          <section className="ia-empty-state" role="alert">
            <div className="ia-card ia-empty-card">
              <span className="ia-chip ia-chip-warn" style={{ alignSelf: 'flex-start' }}>
                {error === 'FACILITY_NOT_IN_SCENARIO' ? 'Scenario mismatch' : 'Unavailable'}
              </span>
              <h2>
                {error === 'FACILITY_NOT_IN_SCENARIO'
                  ? `Facility ${facility} is not active in this scenario`
                  : 'Workspace could not be loaded'}
              </h2>
              <p className="ia-muted">
                {error === 'FACILITY_NOT_IN_SCENARIO'
                  ? 'The standard Mumbai corridor runs 3 facilities (A · BKC, B · Sion, C · Chembur). Switch to a 4-facility specialty preset (e.g. Stroke) in Simulation Lab to open Desk D · Parel.'
                  : error}
              </p>
              <div className="ia-row-actions">
                <a
                  className="ia-btn-primary"
                  href={roleUrl(role, 'aw01', error === 'FACILITY_NOT_IN_SCENARIO' ? 'B' : facility)}
                >
                  {error === 'FACILITY_NOT_IN_SCENARIO' ? 'Open Desk B · Sion' : 'Return to AW01'}
                </a>
                <a className="ia-btn-secondary" href="/?role=simulation">
                  Open Simulation Lab
                </a>
                <a className="ia-btn-sm" href="/#seats">
                  All roles
                </a>
              </div>
            </div>
          </section>
        ) : (
          error && (
            <p className="ia-notice" role="alert">
              <span>
                {error === 'FACILITY_NOT_IN_SCENARIO'
                  ? `Facility ${facility} is only available in 4-facility specialty scenarios.`
                  : error}
              </span>
              <a
                className="ia-btn-sm"
                href={roleUrl(role, 'aw01', error === 'FACILITY_NOT_IN_SCENARIO' ? 'B' : facility)}
              >
                {error === 'FACILITY_NOT_IN_SCENARIO' ? 'Open Desk B' : 'Return to aw01'}
              </a>
            </p>
          )
        )}
        {writeError && (
          <p className="ia-notice" role="alert">
            {writeError} <button onClick={() => setWriteError('')}>Dismiss</button>
          </p>
        )}

        {director && v && (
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

        {v ? (
          <fieldset key={v.epoch} className="ia-fieldset" disabled={busy || offline}>
            {role === 'dispatch' ? (
              <Coordination
                v={v}
                send={send}
                links={links}
                onSelectCase={(nextId) => onNavigate(role, nextId)}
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
                onFacility={(nextFac) => onNavigate('desk', id, nextFac)}
              />
            ) : (
              <Simulation v={v} send={send} />
            )}
          </fieldset>
        ) : (
          !error && !offline && <p className="splash">Opening case…</p>
        )}
      </main>
    </div>
  )
}
