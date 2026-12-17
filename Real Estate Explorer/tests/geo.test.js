import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { loadGeo, links } from '../src/geo.js'

async function loadWith(t, getFile) {
  const paths = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    paths.push([path, options])
    return new Response(await getFile(path))
  })
  const geo = await loadGeo()
  assert.equal(paths.length, 7)
  for (const [path, options] of paths) {
    assert.match(path, /^\/geo\/[a-z-]+\.json\.gz$/)
    assert.deepEqual(options, { redirect: 'error' })
  }
  return geo
}

test('official maps provide preliminary hints only and do not send listing data', async (t) => {
  const { lookup } = await loadWith(t, (path) => readFile(new URL('../public' + path, import.meta.url)))
  const whiteRock = lookup(49.0261, -122.8112)
  assert.equal(whiteRock.schoolHint, 'Semiahmoo Secondary')
  assert.match(whiteRock.info, /H.T. THRIFT Elementary.*地图未注明学年/)
  assert.equal(whiteRock.zoneHint, undefined)
  assert.equal(whiteRock.school, undefined)
  assert.equal(lookup(49.02, -122.78).schoolHint, 'Earl Marriott Secondary')
  const burnaby = lookup(49.2251, -122.9542)
  assert.equal(burnaby.zoneHint, 'R1')
  assert.match(burnaby.info, /Burnaby 市府地图 · \d{4}-\d\d-\d\d.*OCP 规划用途.*不能据此确定可建规模/)
  assert.equal(burnaby.zone, undefined)
  assert.equal(burnaby.development, undefined)
  assert.equal(lookup(49.18, -122.82).zoneHint, 'RA')
  assert.equal(lookup(49.23, -123.12).zoneHint, 'CD-1 (713)')
  assert.equal(lookup(49.041995, -122.834388).schoolHint, undefined)
  assert.match(lookup(49.041995, -122.834388).info, /中学学区临近边界/)
  assert.match(lookup(49.19, -123.12).info, /未匹配/)
  for (const pair of [
    [null, null],
    [undefined, 49],
    [50, NaN],
    [-122, 49],
    ['49.0261', -122.8112],
  ]) {
    assert.match(lookup(...pair).info, /缺少有效/)
  }
  assert.equal(globalThis.fetch.mock.callCount(), 7)
})

test('multipart polygons, holes, overlaps, near edges and partial load failures', async (t) => {
  const square = (x, y, size) => [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ]
  const feature = (name, coordinates) => ({
    properties: { SCHOOL_NAME: name },
    geometry: { type: 'MultiPolygon', coordinates },
  })
  const { lookup } = await loadWith(t, (path) => {
    if (!path.includes('secondary')) return 'invalid bytes'
    return gzipSync(
      JSON.stringify({
        retrieved: '2026-12-16',
        features: [
          feature('North', [[square(-123, 49, 1), square(-122.9, 49.1, 0.2)], [square(-122, 50, 1)]]),
          feature('Other', [[square(-122.6, 49.4, 0.2)]]),
        ],
      }),
    )
  })
  assert.equal(lookup(49.8, -122.2).schoolHint, 'North Secondary')
  assert.equal(lookup(50.5, -121.5).schoolHint, 'North Secondary')
  assert.equal(lookup(49.2, -122.8).schoolHint, undefined)
  assert.equal(lookup(49.5, -122.5).schoolHint, undefined)
  assert.equal(lookup(49.00001, -122.5).schoolHint, undefined)
  assert.match(lookup(49.8, -122.2).info, /部分地图未加载/)
})

test('locators still work with no map files and never include the address', async (t) => {
  const geo = await loadWith(t, () => {
    throw Error('Offline')
  })
  assert.match(geo.lookup(49.0261, -122.8112).info, /部分地图未加载/)
  const districts = {
    Langley: 35,
    'White Rock, BC': 36,
    'South Surrey': 36,
    Delta: 37,
    Tsawwassen: 37,
    Richmond: 38,
    'Vancouver West': 39,
    'New Westminster': 40,
    Burnaby: 41,
    'Maple Ridge': 42,
    'Pitt Meadows': 42,
    Coquitlam: 43,
    'Port Coquitlam': 43,
    'Port Moody': 43,
    'North Vancouver': 44,
    'West Vancouver': 45,
  }
  for (const [city, district] of Object.entries(districts)) {
    const sources = geo.links(city)
    assert.ok(sources.length >= 2)
    assert.equal(new URL(sources[0].url).searchParams.get('DistrictCode'), 'BC' + district)
    assert.ok(sources.every(({ url }) => url.startsWith('https://')))
  }
  assert.deepEqual(links(null), links('unrecognized city'))
  assert.equal(globalThis.fetch.mock.callCount(), 7)
})

test('local civic addresses require exact, unambiguous street and jurisdiction matches', async (t) => {
  const { lookupAddress } = await loadWith(t, (path) =>
    readFile(new URL('../public' + path, import.meta.url)),
  )
  const museum = lookupAddress(' 14970  Marine Drive ', 'White Rock, BC')
  assert.equal(museum.schoolHint, 'Semiahmoo Secondary')
  assert.equal(museum.lat, 49.021698)
  assert.equal(museum.lng, -122.807443)
  assert.deepEqual(lookupAddress('14970 MARINE DR.', 'White Rock'), museum)
  assert.equal(lookupAddress('14864 17 Avenue', 'South Surrey').zoneHint, 'R4')
  assert.deepEqual(lookupAddress('14970 Marine Drive', 'Burnaby'), {})
  assert.deepEqual(lookupAddress('14970 Marine Drive', 'Surrey'), {})
  assert.deepEqual(lookupAddress('14970 Marine', 'White Rock'), {})
  assert.deepEqual(lookupAddress('301-14970 Marine Drive', 'White Rock'), {})
  const ambiguous = lookupAddress('15322 Buena Vista Ave', 'White Rock')
  assert.equal(ambiguous.lat, undefined)
  assert.match(ambiguous.info, /多个/)
  assert.equal(globalThis.fetch.mock.callCount(), 7)
})
