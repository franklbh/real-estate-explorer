import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { appendBatch, civicAddress, fileKey, parseListings, propertyAddress } from '../src/import.js'
import { identity, initial, scoreRow } from '../src/model.js'
import { normalizeHeading, pageColumns } from '../extension/columns.js'

test('CSV, paste and extension use the same Paragon fields, separately tracking mode and dwelling', () => {
  for (const key of Object.values(pageColumns)) assert.equal(fileKey(key), key)
  const headers = [
    'MLS® Number',
    'Listing Type',
    'Property Type',
    'Type of Dwelling',
    'Total Beds',
    'Total Baths',
    'Floor Area - Total (Sq.Ft.)',
    'Monthly Rent',
    'Rental Status',
    'AX1',
    'BB5',
    'Fuel/Heating',
  ]
  const rows = [
    ['001', 'ML Listing', 'Residential Attached', 'APTU', 2, 1.5, '1,025 sf', 'N/A', '', 1, 1, ''],
    [
      '002',
      'Rental',
      '',
      'Apartment/Condo',
      0,
      1,
      '465',
      'CA$2,650',
      'Available',
      1,
      1,
      'AQ5, Heat Pump',
    ],
    ['003', '', 'House/Single Family', '', 3, 2, 1800, '', '', 0, 0, ''],
  ]
  for (const delimiter of [',', '\t', ';']) {
    const result = parseListings(Papa.unparse([headers, ...rows], { delimiter }))
    assert.equal(result.defaultedMode, 1)
    assert.deepEqual(result.invalidCounts, {})
    assert.deepEqual(result.listings, [
      {
        id: '001',
        mode: 'sale',
        type: 'condo',
        beds: 2,
        baths: 1.5,
        sqft: 1025,
        features: 'AX1 Air Conditioning',
        exposure: 'South',
      },
      {
        id: '002',
        mode: 'rent',
        type: 'condo',
        beds: 0,
        baths: 1,
        sqft: 465,
        price: 2650,
        status: 'Available',
        features: 'Heat Pump',
      },
      { id: '003', mode: 'sale', type: 'house', beds: 3, baths: 2, sqft: 1800 },
    ])
  }
})

test('rental signals may follow the features and ambiguous transactions or prices are not guessed', () => {
  const r = parseListings(
    'ML #,BB5,AX1,Features,List Price,Monthly Rent,Rental Status,Transaction Type\n' +
      'A,1,1,AX1,2900,,Available,\nB,1,1,AX1,,,Available,Sale\nC,1,1,AX1,3000,2000,,rent\n' +
      'D,1,1,AX1,2700,,,maybe\nE,1,1,AX1,2900,2900,,For Lease',
  )
  assert.deepEqual(r.listings, [
    { id: 'A', price: 2900, status: 'Available', mode: 'rent' },
    { id: 'E', price: 2900, mode: 'rent' },
  ])
  assert.equal(r.skipped, 3)
  assert.deepEqual(r.invalidCounts, { mode: 2, price: 1 })
})

test('ambiguous headers never admit private notes, misleading verification, or unsupported price fields', () => {
  const data = parseListings(
    'ML #,Remarks,Realtor Remarks,内部 Public Remarks,School,AC,Ocean,Foreclosure,SP/LP,Gross Taxes,Original Price\n' +
      'R1,PRIVATE,PRIVATE,PRIVATE,PRIVATE,Yes,Yes,Yes,10,5000,500000',
  )
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE/)
  assert.deepEqual(data.listings, [
    { id: 'R1', mode: 'sale', features: 'AX1 Air Conditioning', view: 'BI4 Ocean' },
  ])
  const flags = parseListings(
    'id,remarks,school,ac,ocean,foreclosure,A/C,Verified Private Dock\n' +
      'R1,Unit has no AC,Demo School,false,false,false,true,false',
  ).listings[0]
  assert.equal(flags.ac, false)
  assert.equal(flags.remarks, 'Unit has no AC')
  assert.equal(flags.school, 'Demo School')
  assert.equal(flags.ocean, false)
  assert.equal(flags.foreclosure, false)
  assert.equal(flags.dock, false)
  assert.equal(flags.features, 'AX1 Air Conditioning')
})

test('negated flags stay out of direction and cooling checks, AO and court codes only supply leads', () => {
  const { listings, columns } = parseListings(
    'ML #,BB,Features,BB5,AI8,AX1,AO12,AO22,AB4\n' +
      'R1,BB5=0,AX1:false,No,0,No,yes,X,1\nR2,BB5:N / BB6:Yes,BB5(0),0,1,N,,,',
  )
  assert.deepEqual(listings[0], {
    id: 'R1',
    mode: 'sale',
    features: 'AO12 Marina Nearby · AO22 Waterfront Property · AB4 Court Ordered Sale',
  })
  assert.deepEqual(listings[1], { id: 'R2', mode: 'sale', exposure: 'Southeast', rear: 'West' })
  assert.ok(columns.includes('exposure') && columns.includes('rear') && columns.includes('features'))
  const s = initial(null)
  Object.assign(s.filters, { directions: ['S'], ac: true, dock: true, foreclosure: true })
  const checks = scoreRow(listings[0], s).checks
  for (const key of ['directions', 'ac', 'dock', 'foreclosure']) {
    const check = checks.find((c) => c.key === key)
    assert.equal(check.status, 'unknown')
    assert.equal(!!check.hasLead, ['dock', 'foreclosure'].includes(key))
  }
})

test('a negated group code never contributes its label as affirmative evidence', () => {
  const state = initial(null)
  state.filters.directions = ['S']
  for (const flag of [
    'BB5:0 South',
    'BB5(No) South',
    'BB5=否',
    'BB5 (无)',
    'BB5 - N',
    '无 BB5',
    'BB5=false South',
  ]) {
    const row = parseListings('ML #,Exposure,Features\nA,' + flag + ',' + flag).listings[0]
    assert.equal(row.exposure, undefined, flag)
    assert.equal(row.features, undefined, flag)
    assert.equal(scoreRow(row, state).checks[0].status, 'unknown', flag)
  }
})

test('only a map lookup can supply map hints, and monetary fields must have safe cent amounts', () => {
  const result = parseListings(
    'ML #,City,schoolHint,elementaryHint,zoneHint,List Price,Actual Total\n' +
      'R1,Burnaby,Example Secondary,Example Elementary,R1,90071992547409.92,90071992547410',
  )
  assert.deepEqual(result.listings, [{ id: 'R1', city: 'Burnaby', mode: 'sale' }])
  assert.deepEqual(result.invalidCounts, { price: 1, assessed: 1 })
  assert.doesNotMatch(JSON.stringify(result), /Example Secondary|Example Elementary/)
})

test('raw invalid cell counts stay distinct from missing columns, empty values and skipped rows', () => {
  const r = parseListings(
    '\uFEFFsep=;\r\nML #;Year Built;Beds;Baths;Price;PID;Assessment Year;"Extra, col"\r\n' +
      'R1;2000;0;0;650000.01;111222333;2026;\r\nR2;9999;1.5;1.2;4.111;123;9999;\r\nR3;?;N/A;;;;;\r\nR4;2009',
  )
  assert.deepEqual(r.invalidCounts, {
    yearBuilt: 1,
    beds: 1,
    baths: 1,
    price: 1,
    pid: 1,
    assessmentYear: 1,
  })
  assert.equal(r.skipped, 1)
  assert.equal(r.total, 4)
  assert.ok(r.columns.includes('price') && !r.columns.includes('city'))
  assert.equal(r.listings[0].price, 650000.01)
  assert.equal(r.listings[0].beds, 0)
  assert.equal(r.listings[0].baths, 0)
  assert.deepEqual(r.listings[1], { id: 'R2', mode: 'sale', assessmentMatched: false })
  assert.throws(() => parseListings('id,Address\nR1,A\uFFFD'), /UTF-8/)
})

test('a matching explicit unit preserves its civic number and conflicting unit prefixes are refused', () => {
  for (const address of [
    '#301 · 14970 Marine Drive',
    '301-14970 Marine Drive',
    '301–14970 Marine Drive',
    'Apt. #301, 14970 Marine Drive',
    '301 14970 Marine Drive',
    'Unit 301, 14970 Marine Drive',
    '14970 Marine Drive',
  ])
    assert.equal(propertyAddress(address, '#301'), '#301 · 14970 Marine Drive')
  for (const address of ['14864 17 Avenue', '14864 Marine Drive'])
    assert.equal(civicAddress(address, '14864'), address)
  assert.equal(propertyAddress('302-14970 Marine Drive', '301'), null)
  assert.equal(propertyAddress('302–14970 Marine Drive', '301'), null)
  assert.equal(propertyAddress('Apartment # 302, 14970 Marine Drive', '301'), null)
  const batch = parseListings(
    'ML #,Unit,Address\nA,301,#302 · 14970 Marine Drive\nB,301,14970 Marine Drive',
  )
  assert.equal(batch.skipped, 1)
  assert.equal(batch.listings[0].id, 'B')
})

test('append safely enriches rather than mutating, deduplicates clues and keeps the saved identity', () => {
  const first = parseListings(
    'ML #,Unit,Address,AX1,ac,Year Built,Price\n' +
      'A,#301,14970 Marine Drive,1,false,,805000\nB,200,100 Example Road,0,,1997,500000\nC,301',
  )
  const next = parseListings(
    'ML #,Unit,Address,AX1,AY1,Year Built,Price\n' +
      'a,301,301-14970 MARINE DRIVE,1,1,2001,805000\nB,201,100 Example Road,1,1,2008,500000\n' +
      'D,500,10 Sample Street,,,wrong,601000\nD,500,10 Sample Street,,,2000,601000\n,,,0,0,,',
  )
  const before = structuredClone([first, next])
  const { batch, added, updated, conflicts } = appendBatch(first, next)
  assert.deepEqual([first, next], before)
  assert.deepEqual([added, updated, conflicts], [1, 1, 1])
  assert.deepEqual([batch.total, batch.duplicates, batch.skipped, batch.listings.length], [8, 3, 2, 3])
  assert.equal(identity(first.listings[0]), identity(batch.listings[0]))
  assert.equal(batch.listings[0].yearBuilt, 2001)
  assert.equal(batch.listings[0].ac, false)
  assert.equal(batch.listings[0].features, 'AX1 Air Conditioning · AY1 Air Cond./Central')
  assert.deepEqual(first.listings[1], batch.listings[1])
  assert.equal(batch.listings[2].yearBuilt, 2000)
  assert.match(batch.warnings.join(' '), /冲突/)
  assert.deepEqual(batch.invalidCounts, { yearBuilt: 1 })
  const again = appendBatch(batch, next)
  assert.deepEqual(again.batch.listings, batch.listings)
  assert.deepEqual([again.added, again.updated, again.conflicts], [0, 0, 1])
  assert.equal(again.batch.conflicts, 2)
})

test('no append can overwrite a price or move evidence to another address, unit or parcel', () => {
  const first = parseListings(
    'ML #,Address,Unit,PID,Price,Actual Total,Assessment Year\nR1,100 Demo Street,101,001-002-003,500000,600000,2026',
  )
  for (const row of [
    '100 Demo Street,101,001002003,510000',
    '100 Demo Street,102,001002003,500000',
    '100 Demo Street,,001002003,500000',
    '101 Demo Street,101,001002003,500000',
    '100 Demo Street,101,001002004,500000',
    '100 Demo Street,101,broken,500000',
  ]) {
    const second = parseListings('ML #,Address,Unit,PID,Price,ac,Year Built\nr1,' + row + ',true,2020')
    const result = appendBatch(first, second)
    assert.deepEqual(result.batch.listings, first.listings, row)
    assert.equal(result.conflicts, 1, row)
  }
  const lacking = parseListings('ML #,Year Built\nR1,1998')
  const extra = parseListings('ML #,ac\nR1,true')
  assert.equal(appendBatch(lacking, extra).conflicts, 1)
  const withPid = appendBatch(
    parseListings('ML #,PID\nR1,001-002-003'),
    parseListings('ML #,PID,ac\nR1,001002003,false'),
  )
  assert.equal(withPid.batch.listings[0].ac, false)
})

test('single and split imports require the same property and a source for each complete pair', () => {
  const state = initial(null)
  state.filters.discount = 15
  for (const [a, b, x, y] of [
    ['assessed', 'assessmentYear', 1000000, '2026'],
    ['lat', 'lng', 49.15, -123.1],
    ['school', 'schoolYear', 'Example Secondary', '2026–27'],
  ]) {
    const header = 'ML #,Address,City,Price,' + a + ',' + b + '\n'
    const first = 'R1,100 Main,VRI,700000,' + x + ','
    const partial = 'R1,100 Main,VRI,700000,,' + y
    const complete = 'R1,100 Main,Richmond,700000,' + x + ',' + y
    const imports = (left, right) => [
      parseListings(header + left + '\n' + right),
      appendBatch(parseListings(header + left), parseListings(header + right)).batch,
    ]
    for (const batch of [...imports(first, partial), ...imports(partial, first)]) {
      const [row] = batch.listings
      assert.equal(batch.conflicts, 1)
      assert.ok(row[a] == null || row[b] == null)
      assert.equal(scoreRow(row, state).gap, null)
      const repaired = appendBatch(batch, parseListings(header + complete))
      assert.equal(repaired.updated, 1)
      if (a === 'assessed') assert.equal(scoreRow(repaired.batch.listings[0], state).group, 'match')
    }
    for (const batch of imports(first, complete)) {
      const [row] = batch.listings
      assert.equal(batch.conflicts, 0)
      assert.deepEqual([row.city, row[a], row[b]], ['VRI', x, y])
      if (a === 'assessed') assert.equal(scoreRow(row, state).group, 'match')
    }
  }
})

test('same-file duplicate cannot add verified facts to an addressless listing by ID alone', () => {
  const batch = parseListings('ML #,Price,ac\nR1,700000,\nR1,,true')
  assert.equal(batch.conflicts, 1)
  assert.equal(batch.listings[0].ac, undefined)
})

test('two overlapping synthetic Paragon exports retain every unique listing, including those without exposure', () => {
  const load = (key, start, length) =>
    parseListings(
      'ML #,Address,' +
        key +
        '\n' +
        Array.from({ length }, (_, i) => 'M' + (i + start) + ',' + (i + start) + ' Demo Rd,Yes').join(
          '\n',
        ),
    )
  const combined = appendBatch(load('AX1', 1, 149), load('AY1', 29, 151))
  assert.deepEqual([combined.added, combined.updated, combined.conflicts], [30, 121, 0])
  assert.equal(combined.batch.listings.length, 179)
  assert.equal(combined.batch.listings.filter((r) => !r.exposure).length, 179)
})

test('append preview never pairs a local correction with an unrelated source, including after undo', () => {
  const first = parseListings('ML #,Address,Price\nL1,100 Main,700000')
  const [raw] = first.listings
  for (const [a, b, x, y, bad] of [
    ['assessed', 'assessmentYear', 1000000, '2026', 1200000],
    ['school', 'schoolYear', 'Semiahmoo Secondary', '2026-27', 'Other Secondary'],
    ['lat', 'lng', 49.02, -122.84, 49.09],
  ]) {
    const append = (v1, v2, edits) =>
      appendBatch(
        first,
        parseListings(['ML #,Address,' + a + ',' + b, ['L1', '100 Main', v1, v2].join(',')].join('\n')),
        (row) => {
          assert.equal(row, raw)
          return edits
        },
      )
    for (const result of [
      append('', y, { [a]: x }),
      append(x, '', { [b]: y }),
      append(bad, y, { [a]: x }),
      append(x, y, { [a]: null }),
    ]) {
      assert.equal(result.conflicts, 1)
      assert.equal(result.updated, 0)
      assert.equal(result.batch.listings[0], raw)
    }
    const ok = append(x, y, { [a]: x, note: 'local review' })
    assert.equal(ok.updated, 1)
    const [restored] = ok.batch.listings
    assert.deepEqual(restored, { ...raw, [a]: x, [b]: y })
    assert.equal(raw[b], undefined)
  }
})

test('Paragon Spreadsheet abbreviations survive both CSV and page capture', () => {
  const csv =
    'ML #,Status,City,Address,Sub-Area/Community,Price Per SQFT,Sold Date,Price,Tot BR,Tot Baths,TotFlArea,Yr Blt,TypeDwel\n' +
    'DEMO1,A,Richmond,101 100 Test Street,Central,$700,,"$850,000",2,3,"1,050",2009,Apartment/Condo'
  const expected = {
    id: 'DEMO1',
    status: 'A',
    city: 'Richmond',
    address: '101 100 Test Street',
    area: 'Central',
    price: 850000,
    beds: 2,
    baths: 3,
    sqft: 1050,
    yearBuilt: 2009,
    type: 'condo',
    mode: 'sale',
  }
  assert.deepEqual(parseListings(csv).listings, [expected])
  for (const [header, key] of [
    ['Tot BR', 'beds'],
    ['Tot Baths', 'baths'],
    ['TotFlArea', 'sqft'],
    ['TypeDwel', 'type'],
    ['Sub-Area/Community', 'area'],
    ['VwSpecify', 'view'],
    ['PublicRmrk', 'remarks'],
  ]) {
    assert.equal(pageColumns[normalizeHeading(header)], key)
  }
})
