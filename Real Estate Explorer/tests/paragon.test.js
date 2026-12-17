import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate, readSearch } from '../src/engine.js'
import { appendBatch, parseListings } from '../src/import.js'
import { initial, scoreRow, sorted } from '../src/model.js'

const standard = [
  'ML #,Status,Address,Price,City,TypeDwel,Tot BR',
  'X1,A,12 345 Test Road,800000,Richmond,APTU,2',
  'X2,A,8 1200 No. 3 Road,800000,Richmond,APTU,2',
].join('\r\n')
const fields = (
  'ML #|Status|Street Name|List Price|City|Type of Dwelling|Total Bedrooms|Public Remarks|' +
  'Unit AIRCO|Amenities AIRCO|Heating GEOTH|Heating HPUMP|Seller CRTSL|Faces S|Faces SE|' +
  'View OCE|View WAT|Site MARIN|Site WATFP|PID|'
).split('|')
const unit2 = (
  'X2|Active|No. 3|800000|Richmond|APTU|2|"Bright" home with a courtyard.|' +
  '|581|497||||640||2037|475||001-100-002|'
).split('|')
const unit1 = (
  'X1|Active|Test|800000|Richmond|APTU|2|Air-conditioned corner unit.|' +
  '540|||498|357|639||2033|||485|001-100-001|'
).split('|')
const tsv = (rows) => rows.map((r) => r.join('\t')).join('\r\n')
const custom = tsv([fields, unit2, unit1])

test('paired import matches on ML #, keeps literal quotes and adds features to a prior spreadsheet', () => {
  const batch = parseListings(standard, custom)
  assert.deepEqual(parseListings(custom, standard), batch)
  assert.deepEqual(batch.invalidCounts, {})
  const [a, b] = batch.listings
  assert.equal(a.id, 'X2')
  assert.equal(a.address, '8 1200 No. 3 Road')
  assert.equal(a.remarks, unit2[7])
  assert.equal(a.exposure, 'Southeast')
  assert.equal(a.features, 'AY1 Air Cond./Central · AQ4 Geothermal · AO12 Marina Nearby')
  assert.equal(a.view, 'BI8 Water')
  assert.equal(b.address, '12 345 Test Road')
  assert.equal(b.pid, '001-100-001')
  assert.equal(b.exposure, 'South')
  assert.equal(
    b.features,
    'AX1 Air Conditioning · AQ5 Heat Pump · AB4 Court Ordered Sale · AO22 Waterfront Property',
  )
  assert.equal(b.view, 'BI4 Ocean')
  const merged = appendBatch(parseListings(standard), batch)
  assert.equal(merged.conflicts, 0)
  assert.equal(merged.updated, 2)
  assert.equal(merged.batch.listings[0].exposure, 'South')
  const single = parseListings(custom)
  assert.ok(single.listings.every((r) => !r.address))
  assert.match(single.warnings.join(' '), /只有街名/)
  assert.equal(
    parseListings('ML #\tAddress\tPublicRmrk\tVwSpecify\nX1\t123 Main\t"Quoted\tTSV"\tOcean').listings[0]
      .remarks,
    'Quoted\tTSV',
  )
})

test('paired import refuses mismatched, missing, ambiguous or stale source rows', () => {
  for (const input of [
    standard.replace('X1', 'X9'),
    standard.replace('X1', 'X2'),
    standard.split('\r\n').slice(0, 2).join('\r\n'),
    standard.replace('X1,A', 'X1,S'),
    standard.replace('X1,A', 'X1,'),
    standard.replace('800000', '800001'),
    standard.replace('Richmond', 'Delta'),
    standard.replace('12 345 Test Road', 'Test'),
    standard.replace('Test Road', 'Tester Road'),
    standard.replace('APTU,2', 'APTU,3'),
    standard.replace('APTU', 'House'),
    standard.replace('Price', 'Monthly Rent'),
    standard.replace('Tot BR', 'Tot BR,PID').replaceAll('APTU,2', 'APTU,2,invalid'),
  ])
    assert.throws(() => parseListings(input, custom), /不一致/)
  for (const input of [
    custom.replace('X2', 'X1'),
    custom.replace('Test', '12'),
    custom.replace('X1', 'X!'),
    custom.replace('Street Name', 'Address'),
    custom.replace('Street Name', 'Unit'),
    tsv([
      [...fields, 'mode'],
      [...unit2, 'rent'],
      [...unit1, 'sale'],
    ]),
    tsv([
      [...fields, 'Unit'],
      [...unit2, '99'],
      [...unit1, '12'],
    ]),
  ])
    assert.throws(() => parseListings(input, standard))
  assert.throws(() => parseListings(standard, standard), /一起选择/)
  assert.throws(() => parseListings(custom, custom), /一起选择/)
})

test('numeric flags require matching header and ID and never guess a verified value', () => {
  const wrong = parseListings(custom.replace('540', '581').replace('639', '640'))
  assert.deepEqual(wrong.invalidCounts, { features: 1, exposure: 1 })
  assert.equal(wrong.listings[1].exposure, undefined)
  assert.doesNotMatch(wrong.listings[1].features, /AX1|AY1/)
  const labels = ['E', 'N', 'NE', 'NW', 'S', 'SE', 'SW', 'W']
  const headings = ['ML #', 'Street Name', 'Unit AIRCO', ...labels.map((d) => 'Faces ' + d)]
  const rows = labels.map((d, i) => [
    'X' + i,
    'Example',
    '540',
    ...labels.map((_, j) => (i === j ? 635 + i : '')),
  ])
  const batch = parseListings(tsv([headings, ...rows]))
  for (const [i, row] of batch.listings.entries()) {
    const result = evaluate(row, { directions: [labels[i]], ac: true })
    assert.equal(result.checks[0].direction, labels[i])
    assert.equal(result.checks[1].status, 'unknown')
    assert.equal(result.group, 'review')
  }
  const ordinary = parseListings('ML #,BB5,AX1\nX1,639,540')
  assert.deepEqual(ordinary.invalidCounts, { exposure: 1, features: 1 })
})

test('public remarks distinguish court sales and water views from unrelated property features', () => {
  const group = (remarks, key) => evaluate({ remarks }, { [key]: true }).group
  for (const text of ['Quiet courtyard', 'Tennis court', 'Food court nearby'])
    assert.equal(group(text, 'foreclosure'), 'unknown')
  for (const text of ['Court order sale', 'Subject to court approval', 'Foreclosure opportunity'])
    assert.equal(group(text, 'foreclosure'), 'review')
  for (const text of ['Hot water included', 'Waterproof laminate', 'Water fountain'])
    assert.equal(group(text, 'ocean'), 'unknown')
  for (const text of ['Water view', 'Views of the river', 'Waterfront views'])
    assert.equal(group(text, 'ocean'), 'review')
  assert.equal(evaluate({ view: 'Water' }, { ocean: true }).group, 'review')
})

test('unit-specific cooling and general orientation remain distinct when ranking review leads', () => {
  const state = initial(null)
  state.filters = readSearch('客厅朝南或东南，带空调').filters
  const rows = [
    { id: 'clue', remarks: 'South-facing 2-bedroom home.' },
    { id: 'confirmed', exposure: 'South' },
    { id: 'both', exposure: 'South', features: 'Heat Pump' },
    { id: 'match', exposure: 'Southeast', remarks: 'Air-conditioned 2-bedroom, 2-bath residence.' },
    { id: 'blank' },
  ].map((row) => scoreRow(row, state))
  assert.deepEqual(
    rows.map((r) => r.group),
    ['review', 'review', 'review', 'match', 'unknown'],
  )
  assert.deepEqual(
    sorted(rows, 'best').map((r) => r.id),
    ['match', 'both', 'confirmed', 'clue', 'blank'],
  )
  assert.match(rows[3].checks.find((c) => c.key === 'directions').detail, /仅有 Exposure/)
  for (const remarks of [
    'Potential for an air-conditioned corner unit',
    'Air-conditioned lobby only',
    'Another unit is an air-conditioned residence.',
    'Air-conditioned 2-bedroom residence?',
    'Non-air-conditioned corner unit.',
    'Air-conditioned unit next door.',
    'Unit has A/C vents only.',
  ]) {
    assert.notEqual(evaluate({ remarks }, { ac: true }).group, 'match', remarks)
  }
})
