import test from 'node:test'
import assert from 'node:assert/strict'
import { parseListings } from '../src/import.js'
import { prepareTaxJoin, taxTemplate } from '../src/taxJoin.js'

const listings = parseListings(
  'ML #,P.I.D.#,Address\nR1,001-002-003,100 Example\nR2,004005006,200 Example\nR3,,300 Example',
).listings
const header = 'ML #,PropertyID,Actual Totals,Assessment Year,Multi Parcel\n'
const apply = (rows, batch = listings) => prepareTaxJoin(batch, header + rows)

test('separate CSV can join by PID, ML # or both without mutating current records', () => {
  const result = apply(',001002003,"$1,100,000",2026,No\nR2,004-005-006,800000,2025,0\nR3,,650000,2026,')
  assert.deepEqual(result.patches, [
    { id: 'R1', assessed: 1100000, assessmentYear: '2026' },
    { id: 'R2', assessed: 800000, assessmentYear: '2025' },
    { id: 'R3', assessed: 650000, assessmentYear: '2026' },
  ])
  assert.deepEqual(result.issues, [])
  assert.equal(listings[0].assessed, undefined)
})

test('requires an explicit year, total and identifier, never taxes or fuzzy addresses', () => {
  assert.throws(
    () => prepareTaxJoin(listings, 'PID,Actual Total,Tax Year\n001002003,123,2026'),
    /Assessment Year/,
  )
  assert.throws(
    () => prepareTaxJoin(listings, 'PID,Gross Taxes,Assessment Year\n001002003,123,2026'),
    /Actual Total/,
  )
  assert.throws(
    () => prepareTaxJoin(listings, 'Address,Actual Total,Assessment Year\n100 Example,123,2026'),
    /PID/,
  )
  assert.throws(
    () =>
      prepareTaxJoin(listings, 'PID,PropertyID,Actual Total,Assessment Year\n001002003,123,456,2026'),
    /重复/,
  )
  const invalid = apply('R1,,100,,\nR2,,0,2026,\nR3,,200,2026,yes')
  assert.deepEqual(invalid.patches, [])
  assert.equal(invalid.issues.length, 3)
  assert.match(invalid.issues[0].reason, /评估年/)
  assert.match(invalid.issues[2].reason, /多地块/)
})

test('conflicting identifiers and mismatched unit never fall back to a single matching key', () => {
  for (const row of [
    'R1,004005006,500000,2026,',
    'R1,000-000-000,500000,2026,',
    'R1,01002003,500000,2026,',
    'R1,999999999,500000,2026,',
    'R3,001002003,500000,2026,',
    'R4,004005006,500000,2026,',
    'R2,"004005006,001002003",500000,2026,',
  ]) {
    const result = apply(row)
    assert.equal(result.issues.length, 1, row)
    assert.deepEqual(result.patches, [], row)
  }
  const result = prepareTaxJoin(
    [{ id: 'R1', unit: '300' }],
    'ML #\tUnit\tActual Total\tAssessment Year\nR1\t301\t123\t2026',
  )
  assert.match(result.issues[0].reason, /Unit/)
})

test('duplicate rows for the same property are all skipped, including indirect duplicates', () => {
  for (const key of ['R1,', ',001-002-003', 'R1,001002003']) {
    const result = apply('R1,,100,2026,\n' + key + ',100,2026,\nR3,,150,2026,')
    assert.deepEqual(result.patches, [{ id: 'R3', assessed: 150, assessmentYear: '2026' }])
    assert.equal(result.issues.length, 2)
    assert.match(result.issues[0].reason, /重复/)
  }
  const ambiguous = apply(',001002003,100,2026,', [...listings, { id: 'R4', pid: '001002003' }])
  assert.deepEqual(ambiguous.patches, [])
})

test('flags conflict with existing information and accepts exact repeats as unchanged', () => {
  const result = apply('R1,,100,2026,\nR2,,100,2025,\nR3,,100,2026,', [
    { id: 'R1', assessed: 110, assessmentYear: '2026' },
    { id: 'R2', assessed: 100, assessmentYear: '2026' },
    { id: 'R3', assessed: 100, assessmentYear: '2026' },
  ])
  assert.equal(result.unchanged, 1)
  assert.equal(result.issues.length, 2)
  assert.deepEqual(result.patches, [])
})

test('uncertain property records are never enriched even by exact ML #', () => {
  const batch = parseListings(
    'ML #,PID,Multi Parcel\nR1,"001002003;004005006",\nR2,004005006,Y\nR3,001002003,\nR3,002002003,',
  ).listings
  const result = apply('R1,,100,2026,\nR2,,120,2026,\nR3,,140,2026,', batch)
  assert.deepEqual(result.patches, [])
  assert.equal(result.issues.length, 3)
})

test('template includes only identifiers and blank assessment fields, preserves leading zeroes', () => {
  const template = taxTemplate(listings)
  assert.match(template, /R1,001-002-003,,,/)
  assert.doesNotMatch(template, /Example/)
  const result = prepareTaxJoin(
    listings,
    template.replace('001-002-003,,,', '001-002-003,700000,2025,No'),
  )
  assert.deepEqual(result.patches, [{ id: 'R1', assessed: 700000, assessmentYear: '2025' }])
  assert.equal(result.issues.length, 2)
})

test('assessment rows cannot contradict the sale transaction in the current listing', () => {
  const result = prepareTaxJoin(
    listings,
    'ML #,Actual Total,Assessment Year,Listing Type,Monthly Rent,mode\n' +
      'R1,1000000,2026,Rental,,sale\nR2,1000000,2026,,2600,\nR3,1000000,2026,Residential Attached,N/A,sale',
  )
  assert.deepEqual(
    result.patches.map((p) => p.id),
    ['R3'],
  )
  assert.equal(result.issues.length, 2)
})

test('a complete assessment can finish a matching partial record, but cannot change it', () => {
  const first = [
    { id: 'R1', assessed: 1000000 },
    { id: 'R2', assessmentYear: 2026 },
    { id: 'R3', assessed: 2000000 },
  ]
  const result = apply('R1,,1000000,2026,\nR2,,900000,2026,\nR3,,1000000,2026,', first)
  assert.deepEqual(result.patches, [
    { id: 'R1', assessed: 1000000, assessmentYear: '2026' },
    { id: 'R2', assessed: 900000, assessmentYear: '2026' },
  ])
  assert.equal(result.issues.length, 1)
  assert.match(result.issues[0].reason, /冲突/)
  assert.equal(first[0].assessmentYear, undefined)
})
