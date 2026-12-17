import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gzipSync, gunzipSync } from 'node:zlib'
import { loadGeo, links } from '../src/geo.js'
import { parseListings } from '../src/import.js'
import { initial, scoreRow } from '../src/model.js'
import { landReview } from '../src/land.js'

async function loadWith(t, getFile) {
  const paths = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    paths.push([path, options])
    const file = await getFile(path)
    return file instanceof Response ? file : new Response(file)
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
  assert.equal(whiteRock.elementaryHint, 'H.T. THRIFT Elementary')
  assert.equal(lookup(49.0261, -122.8112, '白石镇').schoolHint, whiteRock.schoolHint)
  const wrongCity = lookup(49.0261, -122.8112, 'Burnaby')
  assert.equal(wrongCity.schoolHint, undefined)
  assert.equal(wrongCity.elementaryHint, undefined)
  assert.match(wrongCity.info, /城市不符/)
  assert.match(whiteRock.info, /H.T. THRIFT Elementary.*地图未注明学年/)
  assert.equal(whiteRock.zoneHint, undefined)
  assert.equal(whiteRock.school, undefined)
  assert.equal(lookup(49.02, -122.78).schoolHint, 'Earl Marriott Secondary')
  const burnaby = lookup(49.2251, -122.9542)
  assert.equal(burnaby.zoneHint, 'R1')
  assert.match(burnaby.info, /Burnaby 市府地图 · \d{4}-\d\d-\d\d.*OCP 规划用途.*不能据此确定可建规模/)
  assert.equal(burnaby.zone, undefined)
  assert.match(burnaby.info, /学区未匹配/)
  assert.equal(lookup(49.2251, -122.9542, 'Richmond').zoneHint, undefined)
  assert.equal(lookup(49.23, -123.12, '温西').zoneHint, 'CD-1 (713)')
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
  assert.match(lookup(49.5, -122.5).info, /图层重叠/)
  // Just outside the polygon and in a different latitude band, still within 15 m.
  assert.match(lookup(48.9999, -122.5).info, /临近边界/)
  assert.doesNotMatch(lookup(48.9998, -122.5).info, /临近边界/)
  assert.equal(lookup(49.00001, -122.5).schoolHint, undefined)
  assert.match(lookup(49.8, -122.2).info, /部分地图未加载/)
})

test('locators still work with no map files and never include the address', async (t) => {
  const geo = await loadWith(t, () => {
    throw Error('Offline')
  })
  assert.match(geo.lookup(49.0261, -122.8112).info, /部分地图未加载/)
  assert.match(geo.lookupAddress('14970 Marine Dr', 'White Rock').info, /门牌索引未加载/)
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
  assert.equal(lookupAddress('14864 17 Avenue', '南素理', '14864').zoneHint, 'R4')
  for (const address of [
    '301-14970 Marine Dr',
    '#301 · 14970 Marine Drive',
    'Suite 301 14970 Marine Dr',
  ]) {
    const unit = lookupAddress(address, 'White Rock,BC', '#301')
    assert.equal(unit.lat, museum.lat)
    assert.equal(unit.lng, museum.lng)
    assert.match(unit.info, /未核实单元/)
    assert.equal(lookupAddress(address, 'White Rock', '302').lat, undefined)
    assert.equal(lookupAddress(address, 'White Rock').lat, undefined)
  }
  assert.deepEqual(lookupAddress('14970 Marine Drive', 'Burnaby'), {})
  assert.deepEqual(lookupAddress('14970 Marine Drive', 'Surrey'), {})
  assert.deepEqual(lookupAddress('14970 Marine', 'White Rock'), {})
  assert.deepEqual(lookupAddress('301-14970 Marine Drive', 'White Rock'), {})
  const ambiguous = lookupAddress('15322 Buena Vista Ave', 'White Rock')
  assert.equal(ambiguous.lat, undefined)
  assert.match(ambiguous.info, /多个/)
  assert.equal(globalThis.fetch.mock.callCount(), 7)
})

test('CSV → unit-aware address → separate school hints, never an automatic decision', async (t) => {
  const geo = await loadWith(t, (path) => readFile(new URL('../public' + path, import.meta.url)))
  const [raw] = parseListings(
    'ML #,Address,Unit,City,Type,List Price\nDEMO-U,14970 Marine Drive,301,White Rock,Condo,700000',
  ).listings
  const state = initial(null)
  state.filters.school = 'White Rock Elementary'
  const row = scoreRow(raw, state, geo)
  assert.equal(row.elementaryHint, 'WHITE ROCK Elementary')
  assert.equal(row.schoolHint, 'Semiahmoo Secondary')
  assert.match(row.info, /未核实单元/)
  assert.equal(row.group, 'review')
  assert.equal(row.checks[0].status, 'unknown')
  assert.match(row.checks[0].detail, /WHITE ROCK Elementary/)
  assert.doesNotMatch(row.checks[0].detail, /Semiahmoo/)
  state.filters.school = 'Semiahmoo Secondary'
  assert.match(scoreRow(raw, state, geo).checks[0].detail, /Semiahmoo Secondary/)
  // A partial or contradictory manual pin must not be silently replaced by the civic address.
  state.facts[row.uid] = { lat: 49.2251 }
  assert.equal(scoreRow(raw, state, geo).schoolHint, undefined)
  state.facts[row.uid].lng = -122.9542
  const wrong = scoreRow(raw, state, geo)
  assert.equal(wrong.zoneHint, undefined)
  assert.match(wrong.info, /城市不符/)
  assert.equal(globalThis.fetch.mock.callCount(), 7)
})

test('an uncertain layer does not erase a reliable school at the other level', async (t) => {
  const square = (bottom) => [
    [
      [-123, bottom],
      [-122, bottom],
      [-122, 50],
      [-123, 50],
      [-123, bottom],
    ],
  ]
  const { lookup } = await loadWith(t, (path) => {
    const secondary = path.includes('secondary')
    if (!secondary && !path.includes('elementary')) throw Error('Offline')
    return gzipSync(
      JSON.stringify({
        retrieved: '2026-12-16',
        features: [
          {
            geometry: { type: 'Polygon', coordinates: square(secondary ? 49.1 : 49) },
            properties: { SCHOOL_NAME: secondary ? 'Example Secondary' : 'REGENT ROAD ELEMENTARY' },
          },
        ],
      }),
    )
  })
  const row = lookup(49.10001, -122.5, 'Surrey')
  assert.equal(row.schoolHint, undefined)
  assert.equal(row.elementaryHint, 'REGENT ROAD Elementary')
  assert.match(row.info, /中学学区临近边界/)
  assert.doesNotMatch(row.info, /小学学区临近边界/)
  assert.equal(lookup(49.101, -122.5).schoolHint, 'Example Secondary')
})

test('blank zoning, a 2 m edge and a conflicting parcel prevent R1 estimates', async (t) => {
  const { lookup } = await loadWith(t, (path) => {
    if (!path.includes('burnaby-zoning')) throw Error('Offline')
    return gzipSync(
      JSON.stringify({
        retrieved: '2026-12-16',
        features: ['R1', ' '].map((ZONECODE, i) => ({
          properties: { ZONECODE },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-123 + i, 49],
                [-122 + i, 49],
                [-122 + i, 50],
                [-123 + i, 50],
                [-123 + i, 49],
              ],
            ],
          },
        })),
      }),
    )
  })
  const listing = { type: 'house', city: 'Burnaby', zone: 'R1', lotSqft: 7500 }
  const edge = lookup(49.00001, -122.5, listing.city)
  assert.match(edge.info, /分区临近边界/)
  const blank = lookup(49.5, -121.5, listing.city)
  assert.match(blank.info, /未标明分区代码/)
  for (const hint of [edge, blank]) {
    assert.equal(hint.zoneHint, undefined)
    assert.match(landReview({ ...listing, ...hint }).title, /先确认分区/)
  }
  const inside = lookup(49.00003, -122.5, listing.city)
  assert.equal(inside.zoneHint, 'R1')
  assert.match(landReview({ ...listing, ...inside }).title, /4 户/)
})

test('browser-decoded gzip responses from the Vite development server are not decompressed twice', async (t) => {
  const geo = await loadWith(t, async (path) => {
    const bytes = await readFile(new URL('../public' + path, import.meta.url))
    return new Response(gunzipSync(bytes), { headers: { 'Content-Encoding': 'gzip' } })
  })
  const result = geo.lookupAddress('14970 Marine Drive', 'White Rock')
  assert.equal(result.schoolHint, 'Semiahmoo Secondary')
  assert.equal(result.elementaryHint, 'WHITE ROCK Elementary')
  assert.doesNotMatch(result.info, /未加载/)
})
