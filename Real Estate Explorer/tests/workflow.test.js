import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  initial,
  scoreRow,
  identity,
  decision,
  moves,
  countsOf,
  sheet,
  csvHeader,
} from '../src/model.js'
import { parseListings } from '../src/import.js'
import { emptyFilters, parseChat } from '../src/engine.js'
import { demo } from '../src/demo.js'
import { loadGeo } from '../src/geo.js'
import { readFile } from 'node:fs/promises'

test('333 listings including duplicate input and 199 no-direction records remain accounted for', () => {
  const rows = Array.from({ length: 333 }, (_, i) =>
    ['A' + i, 'condo', 'Richmond', 850000, 2, i < 134 ? 'South' : '', true].join(','),
  )
  const batch = parseListings(['ML #,type,City,Price,beds,Exposure,ac', ...rows, rows[10]].join('\n'))
  const state = initial()
  const result = batch.listings.map((r) => scoreRow(r, state))
  assert.equal(batch.duplicates, 1)
  assert.equal(batch.total, 334)
  assert.deepEqual(countsOf(result), { all: 333, match: 134, review: 199, unknown: 0, no: 0 })
})

test('manual decisions stay on one unit and the specific reviewed filter', () => {
  const s = initial(),
    raw = { id: 'A001', address: 'A', type: 'condo', ac: true }
  s.filters = { ...emptyFilters(), directions: ['S'], ac: true }
  s.manual[identity(raw)] = { [decision('directions', s.filters)]: 'yes' }
  assert.equal(scoreRow(raw, s).group, 'match')
  assert.equal(scoreRow({ ...raw, address: 'B' }, s).group, 'review')
  assert.equal(scoreRow({ ...raw, id: 'A002' }, s).group, 'review')
  s.filters.directions = ['E']
  assert.equal(scoreRow(raw, s).group, 'review')
})

test('White Rock preview keeps the initial result and identifies the incremental new home', () => {
  const s = initial(1)
  const next = { ...s, filters: parseChat('预算和学区不变，加上 South Surrey', s.filters) }
  const compare = moves(
    demo.map((r) => scoreRow(r, s)),
    demo.map((r) => scoreRow(r, next)),
  )
  assert.deepEqual(
    compare.added.map((r) => r.city),
    ['South Surrey'],
  )
  assert.deepEqual(compare.removed, [])
  assert.equal(s.filters.cities.length, 1)
})

test('no clues, suggestive text and confirmed flags differ when screening a single criterion', () => {
  for (const [key, remarks] of [
    ['ac', 'Heat Pump'],
    ['ocean', 'Shared rooftop ocean view'],
    ['dock', 'Marina nearby'],
    ['foreclosure', 'Court ordered sale'],
    ['development', 'Potential future rezoning'],
  ]) {
    const s = initial(null)
    const row = { id: 'A4' }
    s.filters[key] = true
    assert.equal(scoreRow(row, s).group, 'unknown')
    assert.equal(scoreRow({ ...row, remarks }, s).group, 'review')
    assert.equal(scoreRow({ ...row, [key]: true }, s).group, 'match')
  }
})

test('updated assessment and direction fields are importable and export is spreadsheet-safe', () => {
  const sample = {
    id: 'A4',
    city: 'Burnaby',
    type: 'house',
    price: 850000,
    ftna: false,
    lotSqft: 5643,
    assessmentYear: '2026',
    assessed: 1000000,
    zone: 'R1',
    yardDirection: 'W',
    multiParcel: false,
  }
  const data =
    csvHeader +
    '\n' +
    csvHeader
      .split(',')
      .map((key) => sample[key] ?? '')
      .join(',')
  const listing = parseListings(data).listings[0]
  const s = initial(null)
  s.filters = { ...s.filters, directions: ['W'], discount: 15 }
  const r = scoreRow(listing, s)
  assert.equal(r.group, 'match')
  assert.equal(r.ftna, false)
  assert.match(sheet([{ ...r, address: '=external()' }]), /"'=external\(\)"/)
})

test('BC municipal address lookup surfaces an unverified school candidate without coordinates', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async (url) => new Response(await readFile(new URL('../public' + url, import.meta.url))),
  )
  const geo = await loadGeo()
  const s = initial(null)
  s.filters.school = 'Semiahmoo Secondary'
  const data = scoreRow({ id: 'DEMO', address: '14970 Marine Drive', city: 'White Rock' }, s, geo)
  assert.equal(data.schoolHint, 'Semiahmoo Secondary')
  assert.equal(data.group, 'review')
  assert.equal(data.school, undefined)
})

test('local phrasing covers development, transliteration and Paragon city code', () => {
  assert.equal(parseChat('Burnaby 独立屋，一改多').development, true)
  assert.equal(parseChat('白石 塞米亚姆学区').school, 'Semiahmoo Secondary')
  const s = initial(null)
  s.filters.cities = ['Richmond']
  assert.equal(scoreRow({ id: 'A', city: 'VRI' }, s).group, 'match')
  s.filters.cities = ['South Surrey']
  assert.equal(scoreRow({ id: 'A', city: 'Surrey' }, s).group, 'review')
})

test('closed listings cannot silently qualify and ambiguous availability is visible', () => {
  const s = initial(null)
  s.filters.mode = 'sale'
  const raw = { id: 'TEST', mode: 'sale' }
  assert.equal(scoreRow({ ...raw, status: 'Sold' }, s).group, 'no')
  assert.equal(scoreRow({ ...raw, status: 'Active Under Contract' }, s).group, 'review')
  assert.equal(scoreRow({ ...raw, status: 'Active' }, s).group, 'match')
})
