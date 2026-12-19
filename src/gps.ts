export type GpsMode = 'simulated' | 'manual' | 'device'

export type GpsStatus =
  | 'simulated'
  | 'manual'
  | 'acquiring'
  | 'fresh'
  | 'low_accuracy'
  | 'stale'
  | 'denied'
  | 'unavailable'
  | 'timeout'

export type GpsFix = {
  mode: GpsMode
  status: GpsStatus
  lat: number | null
  lng: number | null
  accuracy: number | null
  capturedAt: number | null
  receivedAt: number | null
  outsideCoverage: boolean
  errorMessage?: string
}

// Approximate bounding box for the synthetic Mumbai corridor (Kurla–BKC–Sion–Chembur–Parel)
const MUMBAI_BOUNDS = {
  minLat: 18.96,
  maxLat: 19.14,
  minLng: 72.81,
  maxLng: 72.95,
}

export function isWithinSimulatedCoverage(lat: number, lng: number): boolean {
  return (
    lat >= MUMBAI_BOUNDS.minLat &&
    lat <= MUMBAI_BOUNDS.maxLat &&
    lng >= MUMBAI_BOUNDS.minLng &&
    lng <= MUMBAI_BOUNDS.maxLng
  )
}

export function evaluateFixAge(fix: GpsFix, nowMs: number, staleAfterMs = 30_000): GpsFix {
  if (fix.mode !== 'device' || fix.capturedAt == null) return fix
  if (['denied', 'unavailable', 'timeout'].includes(fix.status)) return fix
  if (nowMs - fix.capturedAt > staleAfterMs) {
    return { ...fix, status: 'stale' }
  }
  if (fix.accuracy != null && fix.accuracy > 150) {
    return { ...fix, status: 'low_accuracy' }
  }
  return { ...fix, status: 'fresh' }
}

export function startDeviceGpsWatch(
  onUpdate: (fix: GpsFix) => void,
  options?: { highAccuracy?: boolean; timeoutMs?: number; maxAgeMs?: number },
): () => void {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    onUpdate({
      mode: 'device',
      status: 'unavailable',
      lat: null,
      lng: null,
      accuracy: null,
      capturedAt: null,
      receivedAt: Date.now(),
      outsideCoverage: false,
      errorMessage: 'Browser geolocation API unavailable in this context',
    })
    return () => {}
  }

  let lastTimestamp = 0
  let stopped = false

  onUpdate({
    mode: 'device',
    status: 'acquiring',
    lat: null,
    lng: null,
    accuracy: null,
    capturedAt: null,
    receivedAt: Date.now(),
    outsideCoverage: false,
  })

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (stopped) return
      const { latitude, longitude, accuracy } = pos.coords
      const capturedAt = pos.timestamp || Date.now()
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(accuracy) ||
        capturedAt < lastTimestamp
      ) {
        return
      }
      lastTimestamp = capturedAt
      const status: GpsStatus = accuracy > 150 ? 'low_accuracy' : 'fresh'
      onUpdate({
        mode: 'device',
        status,
        lat: latitude,
        lng: longitude,
        accuracy: Math.round(accuracy),
        capturedAt,
        receivedAt: Date.now(),
        outsideCoverage: !isWithinSimulatedCoverage(latitude, longitude),
      })
    },
    (err) => {
      if (stopped) return
      const status: GpsStatus =
        err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'
      onUpdate((prevFix(status, err.message)))
    },
    {
      enableHighAccuracy: options?.highAccuracy ?? true,
      timeout: options?.timeoutMs ?? 10_000,
      maximumAge: options?.maxAgeMs ?? 5_000,
    },
  )

  return () => {
    stopped = true
    navigator.geolocation.clearWatch(watchId)
  }
}

function prevFix(status: GpsStatus, errorMessage: string): GpsFix {
  return {
    mode: 'device',
    status,
    lat: null,
    lng: null,
    accuracy: null,
    capturedAt: null,
    receivedAt: Date.now(),
    outsideCoverage: false,
    errorMessage,
  }
}
