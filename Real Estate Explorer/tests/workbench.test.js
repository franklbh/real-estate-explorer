import test from 'node:test'
import assert from 'node:assert/strict'
import { assessment, gapText } from '../src/assessment.js'
import { emptyFilters, evaluate, readSearch, mapDisagrees } from '../src/engine.js'
import { appendBatch, parseListings } from '../src/import.js'
import {
  appendDecisions,
  createBatchReader,
  decision,
  identity,
  initial,
  prepareListing,
  scorePrepared,
  scoreRow,
  sheet,
} from '../src/model.js'
import { report } from '../src/report.js'
import { prepareTaxJoin } from '../src/taxJoin.js'

test('synthetic Richmond search reconciles every row, including 199 missing exposures', () => {
  // Same marginal counts as paragon-review.md. IDs, prices and overlaps are synthetic.
  const batch = parseListings(
    [
      'ML #,City,Type,List Price,Beds,Baths,Status,BB,AX1,AY1,Heating',
      ...Array.from({ length: 333 }, (_, i) =>
        [
          'M' + i,
          'VRI',
          'APTU',
          1000000,
          2,
          2,
          'A',
          i < 30 ? 'BB5' : i < 54 ? 'BB6' : i < 134 ? 'BB2' : '',
          i < 149 ? 'Y' : '',
          i >= 28 && i < 179 ? 'Y' : '',
          i >= 38 && i < 186 ? 'AQ5' : '',
        ].join(','),
      ),
    ].join('\n'),
  )
  const { filters, warnings } = readSearch(
    '列治文公寓，100万以内，正好两卧，至少两卫，客厅朝南或东南',
    emptyFilters(),
  )
  assert.deepEqual(warnings, [])
  const prepared = batch.listings.map((raw) => prepareListing(raw, {}))
  const analyze = (f) =>
    report(
      prepared.map((r) => scorePrepared(r, f, {})),
      f,
      false,
    )
  const summary = analyze(filters)
  assert.deepEqual(summary.stats, { all: 54, match: 54, review: 0, unknown: 199, no: 80 })
  assert.equal(summary.reasons[0].key, 'directions')
  assert.equal(summary.reasons[0].items.size, 80)
  assert.equal(analyze({ ...filters, directions: ['S'] }).stats.match, 30)
  const cooling = analyze({ ...filters, directions: [], ac: true })
  assert.deepEqual(cooling.stats, { all: 186, match: 0, review: 186, unknown: 147, no: 0 })
  const partial = analyze({ ...filters, ac: true })
  assert.deepEqual(partial.stats, { all: 106, match: 0, review: 106, unknown: 147, no: 80 })
  assert.equal(partial.review.find((x) => x.key === 'directions').count, 52)
  assert.equal(partial.review.find((x) => x.key === 'ac').count, 106)
})

test('decimal assessment thresholds use exact cents on both sides of the price cap', () => {
  const listing = { assessed: 1000000, assessmentYear: '2026' }
  for (const assessed of [1000000, 1234567.89, 600000.25]) {
    const cents = Math.round(assessed * 100)
    for (let bp = 1; bp < 10000; bp++) {
      const ceiling = Math.floor((cents * (10000 - bp)) / 10000)
      const at = assessment({ ...listing, assessed, price: ceiling / 100 }, 2026, bp / 100)
      const over = assessment({ ...listing, assessed, price: (ceiling + 1) / 100 }, 2026, bp / 100)
      assert.equal(at.limit, ceiling / 100)
      assert.equal(at.meets, true)
      assert.equal(over.meets, false)
    }
  }
  const filters = { ...emptyFilters(), discount: 15 }
  const row = evaluate({ ...listing, price: 850000.01 }, filters, { discount: 'yes' })
  assert.equal(row.group, 'no')
  assert.match(gapText(row.comparison, 1), /< 15%/)
  assert.match(row.checks[0].detail, /\$850,000。/)
  assert.equal(evaluate({ ...listing, price: 850000 }, filters).group, 'match')
  for (const change of [
    { mode: 'rent' },
    { assessmentYear: '2024' },
    { multiParcel: true },
    { assessmentMatched: false },
  ])
    assert.equal(assessment({ ...listing, price: 800000, ...change }, 2026, 15).gap, null)
})

test('tax join respects supplied municipality and unit even with the right ML #', () => {
  const listings = parseListings(
    'ML #,Unit,Address,City,mode\nX,301,14970 Marine Drive,White Rock,sale\nY,302,14970 Marine Drive,White Rock,rent',
  ).listings
  const join = (row) =>
    prepareTaxJoin(
      listings,
      'ML #,Unit,Address,City,Actual Total,Assessment Year\n' + row + ',1000000,2026',
    )
  assert.equal(join('X,#301,14970 Marine Drive,白石').patches.length, 1)
  for (const row of [
    'X,302,14970 Marine Drive,White Rock',
    'X,301,14970 Marine Drive,Surrey',
    'Y,302,14970 Marine Drive,White Rock',
    'X,301,#302 - 14970 Marine Drive,White Rock',
  ])
    assert.equal(join(row).patches.length, 0, row)
})

test('export preserves closed status, assessment guards, unit and cents on re-import', () => {
  const s = initial(null)
  const listing = parseListings(
    'ML #,Unit,Address,City,Type,Status,List Price,Beds,Baths,Sq Ft,Actual Total,Assessment Year,Assessment Matched,Multi Parcel\nX,301,14970 Marine Drive,White Rock,APTU,S,850000.01,2,2.5,1010,1000000,2026,No,Yes',
  ).listings[0]
  const [again] = parseListings(sheet([scoreRow(listing, s)])).listings
  assert.deepEqual(again, listing)
  assert.equal(scoreRow(again, s).group, 'no')
  assert.equal(assessment(again, 2026, 15).gap, null)
})

test('append does not turn a manual living room decision into a rear yard decision', () => {
  const s = initial(null)
  s.batch = parseListings('ML #,Address,Exposure\nX,100 Test Road,South')
  s.filters.directions = ['S']
  s.filters.ac = true
  const uid = identity(s.batch.listings[0])
  s.manual[uid] = { [decision('directions', s.filters)]: 'yes', [decision('ac', s.filters)]: 'yes' }
  const incoming = parseListings('ML #,Address,Type,Rear Yard Exposure\nX,100 Test Road,House,North')
  const { batch } = appendBatch(s.batch, incoming)
  const manual = appendDecisions(s, batch)
  const row = scoreRow(batch.listings[0], { ...s, manual })
  assert.equal(row.group, 'no')
  assert.deepEqual(row.override, { ac: 'yes' })
  assert.equal(appendBatch(batch, incoming).updated, 0)
})

test('saved filters tolerate missing newer keys, old imported hints cannot claim to be from GIS', () => {
  const s = initial(null)
  s.filters = { ...s.filters, cities: ['Delta'], school: 'Semiahmoo Secondary' }
  for (const key of ['minSqft', 'maxSqft', 'maxBeds', 'maxBaths']) delete s.filters[key]
  const raw = { id: 'X', city: 'Tsawwassen', schoolHint: 'Semiahmoo Secondary', zoneHint: 'R1' }
  const row = scoreRow(raw, s)
  assert.equal(row.group, 'unknown')
  assert.equal(row.zoneHint, undefined)
  assert.equal(scoreRow({ ...raw, school: 'Other Elementary' }, s).group, 'review')
  s.filters.cities = ['Tsawwassen']
  assert.equal(scoreRow({ ...raw, city: 'Delta', area: 'Ladner' }, s).group, 'no')
  assert.equal(scoreRow({ ...raw, city: 'Delta' }, s).group, 'review')
})

test('a reminder about unsupported requirements cannot become a positive filter', () => {
  const s = initial().filters
  for (const q of [
    '找列治文公寓，客厅不朝西',
    '找独立屋，坐北朝南',
    '找独立屋，一楼有卧室和卫生间',
    'Richmond, a 2 bed condo with den',
    '找公寓，必须有heat pump',
    '找列治文公寓，楼层至少10层',
    '找白石独立屋，低于评估价15%以内',
    'no more than 15% below assessed value',
    '低于估值10%到15%',
    '找独立屋，低于估值10%，低于估值15%',
  ]) {
    const result = readSearch(q, s)
    assert.ok(result.warnings.length, q)
    assert.deepEqual(result.filters, s, q)
  }
  const previous = { ...emptyFilters(), mode: 'sale', discount: 15, assessmentYear: 2026 }
  assert.deepEqual(readSearch('取消低于评估价15%，预算改成300万', previous).filters, {
    ...emptyFilters(),
    mode: 'sale',
    maxPrice: 3000000,
  })
  assert.equal(readSearch('找公寓，月租三千五百元，2房').filters.maxPrice, 3500)
})

test('same school and zone formatting produce no spurious map conflict', () => {
  const row = {
    school: 'H.T. Thrift Elementary School',
    elementaryHint: 'H T THRIFT Elementary',
    schoolHint: 'Semiahmoo Secondary',
    zone: 'R-1',
    zoneHint: 'R1',
  }
  assert.equal(mapDisagrees(row, 'school'), false)
  assert.equal(mapDisagrees(row, 'zone'), false)
  assert.equal(mapDisagrees({ ...row, school: 'Earl Marriott Secondary' }, 'school'), true)
  assert.equal(mapDisagrees({ ...row, zone: 'R10' }, 'zone'), true)
  assert.equal(assessment({ price: 1000000, assessed: 1e307, assessmentYear: 2026 }, 0, 15).gap, null)
})

test('spoken Chinese rent, bounded prices and multi-condition refinements are unambiguous', () => {
  for (const [msg, value] of [
    ['月租三千五', 3500],
    ['月租三千零五', 3005],
    ['预算一百二万', 1200000],
    ['预算一百零二万', 1020000],
  ]) {
    assert.equal(readSearch(msg).filters.maxPrice, value, msg)
  }
  for (const msg of ['预算介于80和90万', '预算介于80万和90万之间']) {
    const { warnings, filters } = readSearch(msg)
    assert.deepEqual(warnings, [])
    assert.deepEqual([filters.minPrice, filters.maxPrice], [800000, 900000])
  }
  const rent = readSearch('租房，1800–2000，两房')
  assert.deepEqual(rent.warnings, [])
  assert.deepEqual(rent.filters, {
    ...emptyFilters(),
    mode: 'rent',
    beds: 2,
    minPrice: 1800,
    maxPrice: 2000,
  })
  assert.ok(readSearch('1990-2000', rent.filters).warnings.length)
  assert.equal(readSearch('租房，建于1990-2000，两房').filters.minYear, 1990)
  assert.equal(readSearch('找公寓，必须有空调且有海景').filters.ocean, true)
})

test('local edits refresh only affected evidence across both rounds, including manual undo', () => {
  const sample = Array.from({ length: 1000 }, (_, i) => ({
    id: 'L' + i,
    address: i + ' Test St',
    price: 750000,
    city: 'White Rock',
  }))
  let lookups = 0
  const read = createBatchReader({
    lookupAddress() {
      lookups++
      return { schoolHint: 'Semiahmoo Secondary' }
    },
  })
  const current = { ...emptyFilters(), school: 'Semiahmoo Secondary', maxPrice: 800000 }
  const prev = { ...current, maxPrice: 700000 }
  const uid = identity(sample[3])
  const state = { facts: {}, manual: {}, filters: current }
  const first = sample.map((raw) => read(raw, state))
  const older = sample.map((raw) => read(raw, state, prev))
  assert.equal(lookups, sample.length)
  const facts = { [uid]: { price: 650000 } }
  const manual = { [uid]: { [decision('school', current)]: 'yes' } }
  const edited = { facts, manual, filters: current }
  for (const [i, raw] of sample.entries()) {
    const a = read(raw, edited)
    const b = read(raw, edited, prev)
    if (i === 3) {
      assert.equal(a.group, 'match')
      assert.equal(b.group, 'match')
      assert.equal(read(raw, { ...edited, manual: {} }, prev).group, 'review')
      assert.equal(read(raw, { ...edited, facts: {} }, prev).group, 'no')
    } else {
      assert.equal(a, first[i])
      assert.equal(b, older[i])
    }
  }
  assert.equal(lookups, sample.length + 2)
  assert.equal(read({ ...sample[3], price: 900000 }, state).group, 'no')
  assert.equal(lookups, sample.length + 3)
})

test('bare assessment display uses cents before rounding exact and near-integer gaps', () => {
  const target = { assessed: 100001, price: 85000.85, assessmentYear: 2026 }
  assert.equal(gapText(assessment(target)), '低于估值 15.00%')
  assert.equal(assessment(target, 2026, 15).meets, true)
  assert.equal(gapText(assessment({ ...target, price: 85000.86 })), '低于估值 < 15%')
  assert.equal(gapText(assessment({ ...target, price: 100000.99 })), '低于估值 < 0.01%')
  assert.equal(assessment({ ...target, price: 100000.99 }).amount, 0.01)
})

test('manually unknown transactions stay unknown through export, append and assessment joins', () => {
  const state = initial(null)
  const source = parseListings(
    'ML #,Address,Mode,BB5,Price,Actual Total,Assessment Year\nL,100 Test Road,sale,1,700000,1000000,2026',
  )
  const [raw] = source.listings
  state.filters.directions = ['S']
  assert.equal(scoreRow(raw, state).group, 'match')
  const uid = identity(raw)
  for (const mode of [null, 'rent']) {
    state.facts[uid] = { mode, price: 3500 }
    const edited = scoreRow(raw, state)
    assert.equal(edited.group, 'review')
    assert.equal(edited.gap, null)
    const saved = parseListings(sheet([edited]))
    assert.equal(saved.listings[0].mode, mode)
    assert.equal(scoreRow(saved.listings[0], initial(null)).gap, null)
    const update = parseListings('ML #,Address,Mode,Year Built\nL,100 Test Road,sale,2021')
    assert.equal(appendBatch(saved, update).conflicts, 1)
    assert.equal(appendBatch(source, update, () => state.facts[uid]).conflicts, 1)
    const tax = prepareTaxJoin([{ id: 'L', mode }], 'ML #,Actual Total,Assessment Year\nL,1000000,2026')
    assert.equal(tax.patches.length, 0)
    assert.match(tax.issues[0].reason, /出租|买租/)
  }
  state.facts[uid].planDirection = 'S'
  assert.equal(scoreRow(raw, state).group, 'match')
  const explicit = parseListings('ML #,Mode,BB5,AX1\nT,unknown,1,1')
  assert.equal(explicit.defaultedMode, 0)
  assert.deepEqual(explicit.listings, [{ id: 'T', mode: null }])
})

test('previous results stay reusable after refinements, including a restored workspace', () => {
  const raw = { id: 'A', price: 650000 }
  const [a, b, c, d] = [600000, 700000, 800000, 900000].map((maxPrice) => ({
    ...emptyFilters(),
    maxPrice,
  }))
  for (const restored of [false, true]) {
    const read = createBatchReader()
    const run = (filters, compare) => read(raw, { facts: {}, manual: {}, filters }, compare)
    const first = !restored && run(a)
    const second = run(b)
    const prior = run(b, a)
    assert.equal(prior.group, 'no')
    if (!restored) assert.equal(prior, first)
    const third = run(c)
    assert.equal(third.group, 'match')
    assert.equal(run(c, b), second)
    run(d)
    assert.equal(run(d, c), third)
  }
})

test('a required discount excludes rentals even when another requirement matches', () => {
  const listing = { id: 'R', mode: 'rent', price: 3000, ac: true }
  const state = initial(null)
  state.filters = readSearch('带空调，低于评估价15%').filters
  assert.equal(state.filters.mode, 'sale')
  assert.equal(scoreRow(listing, state).group, 'no')
  state.filters = readSearch('带空调，最好低于评估价15%').filters
  assert.equal(state.filters.mode, '')
  assert.equal(scoreRow(listing, state).group, 'match')
})
