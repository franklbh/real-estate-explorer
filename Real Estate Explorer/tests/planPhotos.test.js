import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectPhoto, looksLikePlan } from '../src/planPhotos.js'

function picture(width = 200, height = 160, background = 255) {
  const data = new Uint8ClampedArray(width * height * 4)
  function rect(x, y, w, h, r = 0, g = r, b = r) {
    for (let i = y; i < y + h; i++)
      for (let j = x; j < x + w; j++) data.set([r, g, b, 255], 4 * (i * width + j))
  }
  rect(0, 0, width, height, background)
  return { data, width, height, rect }
}

test('prioritizes dark floor plan strokes in landscape and portrait thumbnails', () => {
  for (const [w, h] of [
    [240, 160],
    [100, 180],
  ]) {
    const page = picture(w, h, 240)
    for (const x of [10, w - 14]) page.rect(x, 10, 4, h - 20)
    for (const y of [10, h - 14]) page.rect(10, y, w - 20, 4)
    assert.equal(looksLikePlan(page), false, 'a frame alone has no partitions')
    page.rect(w / 2, 10, 2, h / 2, 105)
    page.rect(10, h / 2, w / 2 - 10, 2, 105)
    assert.equal(looksLikePlan(page), true)
  }
})

test('skips blank, dark, tiny, speckled and coloured scene thumbnails', () => {
  const scene = picture()
  scene.rect(0, 0, 200, 80, 135, 206, 235)
  scene.rect(0, 80, 200, 80, 94, 131, 67)
  for (const x of [10, 60, 110]) scene.rect(x, 30, 4, 100)
  for (const y of [30, 100]) scene.rect(10, y, 104, 4)
  const noise = picture()
  for (let k = 0; k < noise.data.length; k += 4) if (Math.sin(k) > 0.92) noise.data.fill(0, k, k + 3)
  for (const image of [picture(), picture(200, 160, 28), picture(8, 6), noise, scene])
    assert.equal(looksLikePlan(image), false)
})

test('text and horizontal dividers alone do not look like a floor plan', () => {
  const page = picture()
  for (let y = 8; y < 140; y += 16) {
    for (let x = 8; x < 180; x += 9) page.rect(x, y, 4, 6)
    page.rect(8, y + 9, 172, 1)
  }
  assert.equal(looksLikePlan(page), false)
})

test('rejects empty, unsupported or oversize photos before decoding', async () => {
  await assert.rejects(inspectPhoto(new Blob([], { type: 'image/jpeg' })), /为空/)
  await assert.rejects(inspectPhoto(new Blob(['pdf'], { type: 'application/pdf' })), /PNG/)
  await assert.rejects(inspectPhoto({ type: 'image/webp', size: 15_000_001 }), /15 MB/)
})
