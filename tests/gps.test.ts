import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evaluateFixAge, isWithinSimulatedCoverage, type GpsFix } from '../src/gps.ts'

test('isWithinSimulatedCoverage checks Mumbai corridor bounds', () => {
  assert.equal(isWithinSimulatedCoverage(19.05, 72.88), true)
  assert.equal(isWithinSimulatedCoverage(18.96, 72.81), true)
  assert.equal(isWithinSimulatedCoverage(19.14, 72.95), true)
  assert.equal(isWithinSimulatedCoverage(18.95, 72.88), false)
  assert.equal(isWithinSimulatedCoverage(19.05, 72.96), false)
})

test('evaluateFixAge classifies fresh, stale (>30s), and low_accuracy (>150m) device fixes', () => {
  const now = 100_000
  const base: GpsFix = {
    mode: 'device',
    status: 'fresh',
    lat: 19.05,
    lng: 72.88,
    accuracy: 25,
    capturedAt: now - 10_000,
    receivedAt: now - 10_000,
    outsideCoverage: false,
  }
  assert.equal(evaluateFixAge(base, now).status, 'fresh')
  assert.equal(evaluateFixAge({ ...base, capturedAt: now - 30_001 }, now).status, 'stale')
  assert.equal(evaluateFixAge({ ...base, accuracy: 151 }, now).status, 'low_accuracy')
})
