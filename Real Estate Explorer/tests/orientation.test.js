import test from 'node:test'
import assert from 'node:assert/strict'
import { measureDirection } from '../src/orientation.js'

const center = { x: 0.5, y: 0.5 }
const top = { x: 0.5, y: 0.2 }
const right = { x: 0.8, y: 0.5 }
const bottom = { x: 0.5, y: 0.8 }

test('direction follows North even when the image is rotated', () => {
  const measure = (north, outward) => measureDirection([center, north, center, outward], 200, 200)
  assert.equal(measure(top, right).direction, 'E')
  assert.equal(measure(right, top).direction, 'W')
  assert.equal(measure(bottom, top).direction, 'S')
  assert.equal(measure(bottom, bottom).direction, 'N')
  const near = measure(top, { x: 0.62, y: 0.2 })
  assert.equal(near.nearBoundary, true)
  assert.equal(measure(top, { x: 0.49, y: 0.2 }).direction, 'N')
})

test('image aspect ratio is restored before determining the nearest compass point', () => {
  const points = [center, top, center, { x: 0.6, y: 0.9 }]
  assert.equal(measureDirection(points, 400, 100).direction, 'SE')
  assert.equal(measureDirection(points, 100, 100).direction, 'S')
})

test('partial, malformed or zero-length arrows cannot produce a direction', () => {
  assert.equal(measureDirection([center, top], 200, 100), null)
  assert.equal(measureDirection([center, top, center, center], 200, 100), null)
  assert.equal(measureDirection([center, top, center, right], 200, 0), null)
})
