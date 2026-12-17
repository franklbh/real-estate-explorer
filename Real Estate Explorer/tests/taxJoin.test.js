import test from 'node:test'
import assert from 'node:assert/strict'
import { parseListings } from '../src/import.js'
import { prepareTaxJoin, taxBatch, taxTemplate } from '../src/taxJoin.js'

const listings = parseListings(
  'ML #,P.I.D.#,Address\nR1,001-002-003,100 Example\nR2,004005006,200 Example\nR3,,300 Example',
).listings
const header = 'ML #,PropertyID,Actual Totals,Assessment Year,Multi Parcel\n'
const apply = (rows, batch = listings) => prepareTaxJoin(batch, header + rows)

test('Paragon Tax list includes only unique sale PIDs with unfinished assessments', () => {
  const batch = parseListings(
    [
      'ML #,PID,mode,Actual Total,Assessment Year,Multi Parcel,Assessment Matched',
      'A,001-002-003,sale,,,,',
      'B,004005006,sale,1000000,,,',
      'C,007 008 009,sale,,2026,,',
      'D,010011012,sale,900000,2025,,',
      'E,013014015,rent,,,,',
      'F,016017018,unknown,,,,',
      'G,000000000,sale,,,,',
      'H,019020021,sale,,,yes,',
      'I,022023024,sale,,,,false',
      'J,025026027,sale,,,,',
      'K,025-026-027,sale,700000,2026,,',
      'L,,sale,,,,',
      'M,028029030,sale,,,,',
      'N,028-029-030,rent,,,,',
    ].join('\n'),
  ).listings
  const before = structuredClone(batch)
  const lookup = taxBatch(batch)
  assert.deepEqual(lookup.pendingPids, ['001002003', '004005006', '007008009'])
  const data = lookup.pendingPids.map((pid) => ',' + pid + ',1000000,2026,No').join('\n')
  const result = lookup.preview(header + data)
  assert.deepEqual(result.issues, [])
  assert.deepEqual(
    result.patches.map((r) => r.id),
    ['A', 'B', 'C'],
  )
  assert.deepEqual(batch, before)
  const updated = batch.map((r) => ({ ...r, ...result.patches.find((p) => p.id === r.id) }))
  assert.deepEqual(taxBatch(updated).pendingPids, [])
  assert.equal(lookup.preview(header + 'L,,999000,2026,').patches.length, 1)
})

test('PID-only lookups cannot bypass ambiguous ML # or a conflicting Unit in the batch', () => {
  const batch = taxBatch([
    { id: 'A', pid: '001002003', mode: 'sale' },
    { id: 'a', pid: '004005006', mode: 'sale' },
    { id: 'B', pid: '007008009', mode: 'sale', unit: '3', address: '2-100 Test St' },
  ])
  assert.deepEqual(batch.pendingPids, [])
  const result = batch.preview(header + ',001002003,900000,2026,\n,007008009,800000,2026,')
  assert.deepEqual(result.patches, [])
  assert.match(result.issues[0].reason, /不唯一/)
  assert.match(result.issues[1].reason, /Unit/)
})

test('a repeated building PID stays ambiguous without blocking a different property', () => {
  const repeated = Array.from({ length: 330 }, (_, i) => ({
    id: 'TEST-' + i,
    unit: String(i + 1),
    pid: '001-002-003',
    mode: 'sale',
  }))
  const batch = taxBatch([...repeated, { id: 'SAFE', mode: 'sale', pid: '004005006' }])
  const result = batch.preview(
    header + ',001002003,930000,2026,\n'.repeat(repeated.length) + ',004005006,820000,2026,',
  )
  assert.deepEqual(batch.pendingPids, ['004005006'])
  assert.equal(result.issues.length, repeated.length)
  assert.deepEqual(result.patches, [{ id: 'SAFE', assessed: 820000, assessmentYear: '2026' }])
})

test('each preview retains the correct unit after reordering, skipping and a second paste', () => {
  const batch = taxBatch(
    parseListings('ML #,PID,Unit,Address\nA,001002003,201,100 Test St\nB,004005006,202,100 Test St')
      .listings,
  )
  const result = batch.preview(header + ',004005006,820000,2026,\n,001002003,120000,2026,Yes')
  assert.equal(result.issues.length, 1)
  assert.equal(result.patches.length, 1)
  assert.equal(batch.addressOf(result.patches[0].id), '#202 · 100 Test St')
  const second = batch.preview(header + 'a,,900000,2026,')
  assert.equal(batch.addressOf(second.patches[0].id), '#201 · 100 Test St')
})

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
