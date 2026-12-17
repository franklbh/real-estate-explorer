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

test('out-of-image, non-numeric and missing marks never give a direction', () => {
  for (const bad of [
    null,
    {},
    { x: -0.1, y: 0.1 },
    { x: 1.1, y: 0.2 },
    { x: '0.5', y: 0.8 },
    { x: 0.5, y: NaN },
  ])
    assert.equal(measureDirection([center, bad, center, right], 600, 300), null)
  assert.equal(measureDirection(null, 600, 300), null)
  assert.equal(measureDirection(new Array(4), 600, 300), null)
})

test('all octants account for rotation, aspect ratios, and ±3° boundary review', () => {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  for (const [width, height] of [
    [200, 1200],
    [600, 600],
    [1600, 200],
  ]) {
    const end = (deg) => ({
      x: 0.5 + (80 * Math.sin((deg * Math.PI) / 180)) / width,
      y: 0.5 - (80 * Math.cos((deg * Math.PI) / 180)) / height,
    })
    for (const north of [0, 31, 91, 181, 277, 359]) {
      const measure = (angle) =>
        measureDirection([center, end(north), center, end(north + angle)], width, height)
      for (let i = 0; i < dirs.length; i++) {
        const middle = i * 45
        assert.equal(measure(middle).direction, dirs[i])
        for (const offset of [19.5, 22.5, 25.5]) {
          const uncertain = measure(middle + offset)
          assert.equal(uncertain.nearBoundary, true)
          assert.deepEqual(uncertain.between, [dirs[i], dirs[(i + 1) % 8]])
        }
        assert.equal(measure(middle + 19.49).nearBoundary, false)
        assert.equal(measure(middle + 25.51).nearBoundary, false)
      }
    }
  }
})
