import { useEffect, useRef, useState } from 'react'
import type { View } from '../src/view.ts'
import type { Send } from './shared'

export const REPLAY_INTERVAL_MS = 6000

export type ReplayStatus =
  | { state: 'idle' }
  | { state: 'playing'; epoch?: string; destination: string | null }
  | { state: 'paused' }
  | { state: 'stopped'; reason: string }

export type ReplayController = {
  getStatus: () => ReplayStatus
  canPlay: (v: View, offline?: boolean) => boolean
  start: (v: View, offline?: boolean) => boolean
  pause: () => void
  stop: (reason: string) => void
  sync: (v: View, offline?: boolean, writeError?: string) => void
  dispose: () => void
}

function stopReasonFor(
  v: View,
  playing: Extract<ReplayStatus, { state: 'playing' }>,
  offline?: boolean,
  writeError?: string,
): string | null {
  if (offline) return 'Offline'
  if (writeError) return writeError
  if (v.epoch !== playing.epoch) return 'Simulation reset'
  if (v.destination !== playing.destination) return 'Destination changed'
  if (v.journey === 'arrived' || v.journey === 'handoff' || (v.destination != null && v.position === v.destination)) {
    return 'Arrived at destination'
  }
  if (v.journey === 'cancelled') return 'Journey cancelled'
  if (!v.route?.edges.length) return 'No route available'
  if (v.journey !== 'enroute') return 'Not enroute'
  return null
}

export function canStartReplay(v: View, offline?: boolean): boolean {
  if (offline) return false
  if (!v.route?.edges.length) return false
  if (v.journey !== 'enroute') return false
  if (v.destination == null || v.position === v.destination) return false
  return true
}

export function createReplayController(options: {
  send: (fields: { type: 'travel' }) => unknown
  onStatus?: (status: ReplayStatus) => void
  onStop?: (reason: string) => void
  intervalMs?: number
}): ReplayController {
  const intervalMs = options.intervalMs ?? REPLAY_INTERVAL_MS
  let status: ReplayStatus = { state: 'idle' }
  let timer: ReturnType<typeof setInterval> | null = null
  let inFlight = false
  let disposed = false
  let latestView: View | null = null
  let latestOffline = false
  let latestWriteError: string | undefined

  const clearTimer = () => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  const setStatus = (next: ReplayStatus) => {
    status = next
    options.onStatus?.(status)
  }

  const stop = (reason: string) => {
    clearTimer()
    if (status.state === 'stopped' && status.reason === reason) return
    setStatus({ state: 'stopped', reason })
    options.onStop?.(reason)
  }

  const tick = () => {
    if (disposed || status.state !== 'playing' || inFlight) return
    if (latestView) {
      const reason = stopReasonFor(latestView, status, latestOffline, latestWriteError)
      if (reason) {
        stop(reason)
        return
      }
    } else if (latestOffline) {
      stop('Offline')
      return
    } else if (latestWriteError) {
      stop(latestWriteError)
      return
    }

    inFlight = true
    try {
      const result = options.send({ type: 'travel' })
      Promise.resolve(result).then(
        () => {
          inFlight = false
        },
        (err) => {
          inFlight = false
          if (!disposed && status.state === 'playing') {
            stop(err instanceof Error && err.message ? err.message : 'Version conflict or write error')
          }
        },
      )
    } catch (err) {
      inFlight = false
      if (!disposed && status.state === 'playing') {
        stop(err instanceof Error && err.message ? err.message : 'Version conflict or write error')
      }
    }
  }

  const start = (v: View, offline = false): boolean => {
    if (disposed) return false
    latestView = v
    latestOffline = offline
    if (!canStartReplay(v, offline)) return false
    clearTimer()
    setStatus({ state: 'playing', epoch: v.epoch, destination: v.destination })
    timer = setInterval(tick, intervalMs)
    return true
  }

  const pause = () => {
    clearTimer()
    if (status.state === 'playing') {
      setStatus({ state: 'paused' })
    }
  }

  const sync = (v: View, offline = false, writeError?: string) => {
    latestView = v
    latestOffline = offline
    latestWriteError = writeError
    if (disposed || status.state !== 'playing') return
    const reason = stopReasonFor(v, status, offline, writeError)
    if (reason) {
      stop(reason)
    }
  }

  const dispose = () => {
    disposed = true
    clearTimer()
  }

  return {
    getStatus: () => status,
    canPlay: canStartReplay,
    start,
    pause,
    stop,
    sync,
    dispose,
  }
}

export type ReplayControlsProps = {
  v: View
  send: Send
  offline?: boolean
  writeError?: string
  onStop?: (reason: string) => void
  onReset?: () => void
  resetLabel?: string
}

export function ReplayControls({
  v,
  send,
  offline = false,
  writeError,
  onStop,
  onReset,
  resetLabel = 'Reset demo DB',
}: ReplayControlsProps) {
  const [status, setStatus] = useState<ReplayStatus>({ state: 'idle' })
  const [confirmReset, setConfirmReset] = useState(false)
  const sendRef = useRef(send)
  const onStopRef = useRef(onStop)
  sendRef.current = send
  onStopRef.current = onStop

  const controllerRef = useRef<ReplayController | null>(null)
  if (!controllerRef.current) {
    controllerRef.current = createReplayController({
      send: (fields) => sendRef.current(fields),
      onStatus: setStatus,
      onStop: (reason) => onStopRef.current?.(reason),
    })
  }

  useEffect(() => {
    const controller = controllerRef.current
    return () => {
      controller?.dispose()
    }
  }, [])

  useEffect(() => {
    controllerRef.current?.sync(v, offline, writeError)
  }, [v, offline, writeError])

  const playing = status.state === 'playing'
  const playable = canStartReplay(v, offline)

  const statusText =
    status.state === 'playing'
      ? 'Playing · next segment every 6s'
      : status.state === 'paused'
        ? 'Paused'
        : status.state === 'stopped'
          ? `Stopped: ${status.reason}`
          : playable
            ? 'Ready · 6s per segment'
            : 'Unavailable'

  return (
    <div className="ia-replay-controls">
      <style>{`
        .ia-replay-controls {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .ia-replay-status {
          display: block;
          width: 100%;
          flex-basis: 100%;
          margin-top: 2px;
          font-size: 12px;
          color: var(--muted);
          line-height: 1.35;
        }
        .ia-replay-status.is-playing {
          color: var(--approved);
          font-weight: 600;
        }
        .ia-replay-status.is-stopped {
          color: var(--tight);
          font-weight: 600;
        }
      `}</style>
      {playing ? (
        <button
          type="button"
          className="ia-btn-sm is-active"
          onClick={() => controllerRef.current?.pause()}
        >
          Pause route
        </button>
      ) : (
        <button
          type="button"
          className="ia-btn-sm ia-btn-primary"
          disabled={!playable}
          onClick={() => controllerRef.current?.start(v, offline)}
        >
          Play route
        </button>
      )}
      <button
        type="button"
        className="ia-btn-sm"
        disabled={!playable || playing}
        onClick={() => send({ type: 'travel' })}
      >
        Step forward
      </button>
      {onReset && !confirmReset && (
        <button
          type="button"
          className="ia-btn-sm ia-btn-danger"
          onClick={() => setConfirmReset(true)}
        >
          {resetLabel}
        </button>
      )}
      {onReset && confirmReset && (
        <>
          <button
            type="button"
            className="ia-btn-sm ia-btn-danger"
            onClick={() => {
              controllerRef.current?.pause()
              setConfirmReset(false)
              onReset()
            }}
          >
            Confirm reset
          </button>
          <button
            type="button"
            className="ia-btn-sm"
            onClick={() => setConfirmReset(false)}
          >
            Cancel
          </button>
        </>
      )}
      <small
        role="status"
        aria-live="polite"
        className={
          'ia-replay-status' +
          (status.state === 'playing'
            ? ' is-playing'
            : status.state === 'stopped'
              ? ' is-stopped'
              : '')
        }
      >
        {statusText}
      </small>
    </div>
  )
}
