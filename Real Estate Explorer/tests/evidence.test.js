import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFilters, evaluate, readSearch } from '../src/engine.js'
import { parseListings } from '../src/import.js'
import { initial, scoreRow } from '../src/model.js'

const check = (listing, filter) => evaluate(listing, filter).checks[0]

test('punctuation preserves ambiguous bearings and keeps each view with its location', () => {
  const south = { directions: ['S'] }
  const ocean = { ocean: true }
  assert.equal(evaluate({ exposure: 'South, or north' }, south).group, 'review')
  for (const [filter, remarks] of [
    [south, 'Living room faces S. E.'],
    [south, 'The living room faces south, or north.'],
    [ocean, 'Ocean views from the building entrance, garden from the suite.'],
    [ocean, 'Views of the sea from the building entrance and garden from the suite.'],
  ]) {
    const result = evaluate({ remarks }, filter)
    assert.equal(result.group, 'review', remarks)
    assert.equal(result.checks[0].status, 'unknown', remarks)
    assert.ok(result.checks[0].detail.includes(remarks.slice(0, -1)))
  }
  for (const [filter, remarks] of [
    [south, 'Living room faces S. Enjoy the garden.'],
    [ocean, 'Park views from the building entrance, ocean views from the suite.'],
    [ocean, 'From your balcony, enjoy views of the sea.'],
  ])
    assert.equal(evaluate({ remarks }, filter).group, 'match', remarks)
})

test('ambiguous direction clues survive import and stay in the review list', () => {
  const { listings } = parseListings(
    [
      'ML #,Type,Exposure,Public Remarks',
      'A,APTU,,Living room faces north or south.',
      'B,APTU,,客厅朝南或东南',
      'C,APTU,,Living room faces south?',
      'D,APTU,South?,',
      'E,APTU,,客厅朝南，买家自行核实',
      'F,APTU,North or South,',
      'G,APTU,,Bedroom faces south.',
      'H,APTU,"South,East",',
      'I,APTU,South East,',
      'J,APTU,South,Buyer to verify living room faces south.',
    ].join('\n'),
  )
  const state = { ...initial(null), filters: readSearch('客厅朝南').filters }
  const rows = listings.map((listing) => scoreRow(listing, state))
  for (const row of rows.slice(0, 6)) {
    assert.equal(row.group, 'review', row.id)
    assert.equal(row.checks[0].status, 'unknown', row.id)
    assert.match(row.checks[0].detail, /south|南/i)
  }
  assert.equal(rows[6].group, 'unknown')
  assert.equal(rows[7].group, 'match')
  assert.equal(rows[8].group, 'no')
  assert.equal(rows[9].group, 'match')
  assert.match(rows[9].checks[0].detail, /仅有 Exposure/)
})

test('price bounds include both endpoints and show the actual CAD difference on failures', () => {
  const range = { minPrice: 800_000, maxPrice: 950_000 }
  for (const price of [800_000, 875_000, 950_000]) {
    const result = evaluate({ price }, range)
    assert.equal(result.group, 'match')
    assert.deepEqual(
      result.checks.map((c) => c.key),
      ['minPrice', 'maxPrice'],
    )
  }
  const below = evaluate({ price: 789_500 }, range)
  assert.equal(below.group, 'no')
  assert.match(below.checks[0].detail, /低于.*\$10,500 CAD/)
  const above = evaluate({ price: 955_000.25 }, range)
  assert.equal(above.group, 'no')
  assert.match(above.checks[1].detail, /超出.*\$5,000\.25 CAD/)
  for (const price of [undefined, 0, NaN, -1]) {
    const result = evaluate({ price }, range)
    assert.equal(result.group, 'review')
    assert.ok(result.checks.every((c) => c.status === 'unknown' && c.detail === '未提供'))
  }
  assert.equal(evaluate({ price: 3400 }, { minPrice: 3400 }).group, 'match')
})

test('year built is a single inclusive basic check independent of the assessment year', () => {
  const range = { minYear: 2000, maxYear: 2010 }
  for (const yearBuilt of [2000, '2007', 2010]) {
    const result = evaluate({ yearBuilt, assessmentYear: 2026 }, range)
    assert.equal(result.group, 'match')
    assert.equal(result.checks.length, 1)
    assert.equal(result.checks[0].key, 'yearBuilt')
    assert.equal(result.checks[0].label, '建造年份')
    assert.equal(result.checks[0].detail, String(yearBuilt))
  }
  assert.equal(evaluate({ yearBuilt: 1999 }, { minYear: 2000 }).group, 'no')
  assert.equal(evaluate({ yearBuilt: 2011 }, { maxYear: 2010 }).group, 'no')
  for (const yearBuilt of [undefined, '', 0, '2010-12', 9999]) {
    const result = evaluate({ yearBuilt, assessmentYear: 2001 }, range)
    assert.equal(result.group, 'review')
    assert.equal(result.checks[0].status, 'unknown')
    assert.equal(result.checks[0].detail, '未提供')
  }
  const defaults = emptyFilters()
  for (const key of ['minYear', 'maxYear', 'minPrice', 'maxPrice']) assert.equal(defaults[key], 0)
  assert.deepEqual(evaluate({}, defaults).checks, [])
})

test('explicit negatives cannot become positive feature matches, even with a verified flag', () => {
  for (const [key, remarks] of [
    ['ac', 'Without in-suite A/C'],
    ['ac', '套内不含空调'],
    ['ac', '户内暂未安装空调'],
    ['ac', '室内不能制冷'],
    ['ac', 'The unit has no air-conditioning.'],
    ['ac', 'In-suite A/C: No'],
    ['ac', 'In-suite AC: N'],
    ['ac', '户内空调没有安装。'],
    ['ocean', 'Living room without an ocean view'],
    ['ocean', 'The living room lacks an ocean view.'],
    ['ocean', 'The living room does not have an ocean view.'],
    ['ocean', '客厅海景：无。'],
    ['ocean', '客厅看不到海景'],
    ['dock', 'A property without its own private dock.'],
    ['dock', '没有私人码头'],
    ['foreclosure', 'This is not a foreclosure.'],
  ]) {
    const filters = { [key]: true }
    assert.equal(check({ remarks }, filters).status, 'no', remarks)
    const conflicting = evaluate({ remarks, [key]: true }, filters)
    assert.equal(conflicting.group, 'review', remarks)
    assert.equal(conflicting.checks[0].status, 'conflict', remarks)
    assert.ok(conflicting.checks[0].detail.includes(remarks.replace(/\.$/, '')))
  }
})

test('questions, installation options, restrictions and hypothetical amenities remain leads', () => {
  for (const [key, remarks] of [
    ['ac', 'In-suite AC?'],
    ['ac', 'No A/C restrictions.'],
    ['ac', 'No in-suite A/C permitted.'],
    ['ac', 'Please verify in-suite air conditioning.'],
    ['ac', '户内可安装空调'],
    ['ac', 'In-suite A/C to be installed.'],
    ['ac', 'In-suite A/C roughed in.'],
    ['ac', 'In-suite AC has been disconnected.'],
    ['ac', 'In-suite AC: N/A'],
    ['ac', 'Unit has A/C wiring only.'],
    ['ac', 'The unit has an A/C outlet.'],
    ['ac', 'Unit has A/C if installed.'],
    ['ac', 'In-suite AC in another unit.'],
    ['ac', '户内空调不可用。'],
    ['ac', '户内空调待安装'],
    ['dock', 'Approved plans for your own private dock.'],
    ['dock', 'Own private dock if approved.'],
    ['dock', 'Own private dock requires approval.'],
    ['dock', 'Private dock for exclusive use of neighbours.'],
    ['ocean', 'Living room ocean views subject to tree removal.'],
    ['ocean', 'Ocean view from the living room if trees are trimmed.'],
    ['ocean', 'Ocean view from the living room of another unit.'],
    ['ocean', 'Living room faces north with ocean views from the beach.'],
    ['ocean', 'Living room overlooks garden, ocean view from communal terrace.'],
    ['ocean', '客厅海景已被遮挡。'],
    ['ocean', 'Ocean view from living room?'],
    ['foreclosure', '法拍房？'],
    ['dock', 'Could build your own private dock.'],
    ['dock', 'No private dock fees.'],
  ]) {
    const result = evaluate({ remarks }, { [key]: true })
    assert.equal(result.group, 'review', remarks)
    assert.equal(result.checks[0].status, 'unknown', remarks)
  }
})

test('multiple claims within remarks are compared without borrowing unrelated negatives', () => {
  const filters = { ac: true }
  for (const remarks of [
    'In-suite AC, but no A/C.',
    'Unit has A/C and no in-suite A/C.',
    '户内有空调，但套内没有空调。',
  ]) {
    const result = check({ remarks }, filters)
    assert.equal(result.status, 'conflict', remarks)
    assert.equal(result.source, 'Public Remarks')
    assert.doesNotMatch(result.detail, /核实字段/)
  }
  for (const remarks of [
    'Unit has A/C but no parking.',
    'Unit has A/C and no parking.',
    'A/C is installed in the suite.',
    'In-suite A / C.',
    'The suite has a central air-conditioning system.',
  ]) {
    assert.equal(check({ remarks }, filters).status, 'yes', remarks)
  }
})

test('negated room or yard direction is not support for matching Exposure or Rear Yard', () => {
  const filter = { directions: ['S'] }
  for (const remarks of [
    'This is not a south-facing living room.',
    'The living room does not face south.',
    'The living room isn’t south-facing.',
    '客厅不朝南',
    '客厅没有朝南',
    '客厅不是南向',
    '客厅并不朝南',
  ]) {
    assert.equal(check({ remarks }, filter).status, 'unknown', remarks)
    const result = evaluate({ exposure: 'South', remarks }, filter)
    assert.equal(result.group, 'review', remarks)
    assert.equal(result.checks[0].status, 'conflict', remarks)
    assert.match(result.checks[0].detail, /Exposure.*Public Remarks/)
  }
  const yard = { type: 'house', rear: 'S', remarks: 'The backyard does not face south.' }
  assert.equal(check(yard, filter).status, 'conflict')
  assert.equal(check({ remarks: 'The living room faces S.' }, filter).status, 'yes')
  assert.equal(check({ remarks: '客厅南向' }, filter).status, 'yes')
  assert.equal(evaluate({ remarks: 'South-facing condo.' }, filter).group, 'review')
  assert.equal(evaluate({ type: 'house', remarks: 'South exposure.' }, filter).group, 'unknown')
  assert.equal(check({ remarks: 'The living room faces east and south.' }, filter).status, 'yes')
  assert.equal(check({ remarks: 'South and west-facing living room.' }, filter).status, 'yes')
  assert.match(check({ exposure: 'S' }, filter).detail, /仅有 Exposure/)
})

test('a question, negative tag or relative location cannot establish a compass direction', () => {
  const filter = { directions: ['S'] }
  for (const listing of [
    { remarks: 'Living room is south of the kitchen.' },
    { remarks: 'Living room faces Westminster.' },
    { remarks: 'The living room faces South Surrey.' },
    { remarks: 'The living room faces South Granville.' },
    { remarks: 'The living room faces S.E.' },
    { remarks: 'South-facing living room in neighbouring unit.' },
    { remarks: '客厅朝南素里公园' },
    { exposure: 'S: False' },
    { exposure: 'BB5 - N' },
    { exposure: 'BB5 0' },
    { exposure: 'BB5=否' },
    { features: 'BB5 (无)' },
    { remarks: 'Living room faces south?' },
    { remarks: '客厅朝南？' },
    { exposure: 'South?' },
    { features: 'AX1, BB5: No' },
    { features: 'BB5=false' },
    { features: 'No BB5' },
  ])
    assert.equal(check(listing, filter).status, 'unknown', JSON.stringify(listing))
  assert.equal(check({ exposure: 'BB1: false, BB5: true' }, filter).status, 'yes')
  assert.equal(check({ remarks: 'In South Surrey, the living room faces south.' }, filter).status, 'yes')
  assert.equal(
    check({ remarks: 'In South Granville, the living room faces south.' }, filter).status,
    'yes',
  )
  assert.equal(check({ exposure: 'N' }, { directions: ['N'] }).status, 'yes')
})

test('a missing school level stays open for review while a verified mismatch is explicit', () => {
  const filters = { school: 'Semiahmoo Secondary' }
  const incomplete = evaluate({ school: 'Semiahmoo' }, filters)
  assert.equal(incomplete.group, 'review')
  assert.match(incomplete.checks[0].detail, /School Locator/)
  assert.equal(check({ school: 'Semiahmoo Secondary School' }, filters).status, 'yes')
  assert.equal(check({ school: 'Semiahmoo Elementary' }, filters).status, 'no')
  assert.equal(check({ school: 'Earl Marriott Secondary' }, filters).status, 'no')
  assert.equal(check({ schoolHint: 'Earl Marriott Secondary' }, filters).status, 'unknown')
  assert.equal(check({ school: 'St. John’s Elementary' }, { school: "St John's" }).status, 'yes')
  for (const value of ['N/A', 'Unknown', '未提供', '—', ' ']) {
    assert.equal(check({ school: value }, filters).status, 'unknown')
    assert.equal(check({ zone: value }, { zone: 'R1' }).status, 'unknown')
    assert.equal(check({ city: value }, { cities: ['Richmond'] }).status, 'unknown')
  }
})
