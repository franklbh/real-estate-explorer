import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { parseListings } from '../src/import.js'
import { csvHeader, identity, initial, scoreRow, sheet } from '../src/model.js'
import { normalizeHeading, pageColumns } from '../extension/columns.js'

test('Paragon CSV handles BOM, quoted amounts, multiline public text and a unit number', () => {
  const { listings, total, skipped, duplicates } = parseListings(
    '\uFEFFML #,Unit #,Address,City,Type of Dwelling,List Price,Beds,Baths,Sq. Ft.,BB,Public Remarks,Realtor Remarks\r\n' +
      'R001,1001,10 Example St,Richmond,Apartment/Condo,"$999,990",2,2.5,"1,200",BB6,"Bright, ""sunny""\r\nunit",Do not keep',
  )
  assert.equal(total, 1)
  assert.equal(skipped + duplicates, 0)
  assert.deepEqual(listings[0], {
    id: 'R001',
    unit: '1001',
    address: '#1001 · 10 Example St',
    city: 'Richmond',
    type: 'condo',
    mode: 'sale',
    price: 999990,
    beds: 2,
    baths: 2.5,
    sqft: 1200,
    exposure: 'Southeast',
    remarks: 'Bright, "sunny"\r\nunit',
  })
})

test('pasted Paragon tabs keep cooling clues separate from verified in-unit cooling', () => {
  const { listings } = parseListings(
    'MLS® #\tBB5\tBB6\tAX1\tAY1\tAQ4\tAQ5\tA/C\n001\tX\tNo\tYes\t1\t0\t✓\tYes',
  )
  assert.equal(listings[0].id, '001')
  assert.equal(listings[0].exposure, 'South')
  assert.equal(listings[0].features, 'AX1 Air Conditioning · AY1 Air Cond./Central · AQ5 Heat Pump')
  assert.equal(listings[0].ac, undefined)
  assert.equal(pageColumns.remarks, undefined)
  assert.equal(pageColumns.privateremarks, undefined)
  assert.equal(pageColumns.publicremarks, 'remarks')
  assert.equal(pageColumns.ac, 'AX1')
})

test('year built survives both CSV and the canonical extension headings', () => {
  for (const header of [
    'Year Built',
    'Year Built Actual',
    'Yr Built',
    'Yr. Blt.',
    'Year Blt',
    'Year of Construction',
  ]) {
    const captured = pageColumns[normalizeHeading(header)]
    assert.equal(captured, 'yearBuilt')
    assert.equal(parseListings('ML #,' + header + '\nR1,1990').listings[0].yearBuilt, 1990)
    assert.equal(parseListings('id\t' + captured + '\nR1\t2010').listings[0].yearBuilt, 2010)
  }
  assert.throws(() => parseListings('ML #,Year Built,Yr Blt\nR1,2001,2010'), /yearBuilt/)
})

test('age, renovation, tax and assessment dates cannot supply a construction year', () => {
  const other = [
    'Age',
    'Year',
    'Year Renovated',
    'Year Built / Renovated',
    'Tax Year',
    'Assessment Year',
  ]
  for (const header of other) assert.equal(pageColumns[normalizeHeading(header)], undefined)
  const { listings } = parseListings(
    ['ML #', ...other].join(',') + '\nR1,15,2011,2021,2011/2021,2025,2026',
  )
  assert.deepEqual(listings, [{ id: 'R1', assessmentYear: '2026', mode: 'sale' }])
})

test('blank or malformed construction years stay unknown and valid duplicates can fill a gap', () => {
  const result = parseListings(
    'ML #,Year Built\nR1,\nR2,2001.5\nR3,1990-2010\nR4,9999\nR5,N/A\nR6,\nR6,一九九八',
  )
  assert.deepEqual(
    result.listings.map((r) => r.yearBuilt),
    [undefined, undefined, undefined, undefined, undefined, 1998],
  )
  assert.match(result.warnings.join(' '), /yearBuilt/)
})

test('export and re-import preserve a corrected or deliberately cleared year', () => {
  const sample = { id: 'R1', yearBuilt: 1989 }
  const cells = csvHeader.split(',').map((key) => sample[key] ?? '')
  const [listing] = parseListings(csvHeader + '\n' + cells.join(',')).listings
  const state = initial(null)
  const roundTrip = () => parseListings(sheet([scoreRow(listing, state)])).listings[0]
  assert.equal(roundTrip().yearBuilt, 1989)
  state.facts[identity(listing)] = { yearBuilt: 1998 }
  assert.equal(roundTrip().yearBuilt, 1998)
  state.facts[identity(listing)] = { yearBuilt: null }
  assert.equal(roundTrip().yearBuilt, undefined)
})

test('direct template round-trips numeric fields, verified negatives and property-specific checks', () => {
  const listing = {
    id: 'SAMPLE-01',
    address: '1000 Example',
    city: 'White Rock',
    type: 'house',
    mode: 'sale',
    price: 850000,
    yearBuilt: 1998,
    beds: 3,
    baths: 2,
    sqft: 1500,
    rear: 'SE',
    exposure: 'East',
    planDirection: 'W',
    remarks: 'Example',
    features: 'Heat Pump',
    view: 'Water',
    ac: true,
    ocean: false,
    foreclosure: false,
    dock: true,
    school: 'Example Secondary',
    schoolYear: '2026–27',
    assessed: 1000000,
    assessmentYear: '2026',
    zone: 'RS1',
    development: false,
    lat: 49.1,
    lng: -123.45,
    planUrl: 'https://example.org/plan.pdf',
    lotSqft: 2000,
    assessmentMatched: false,
    multiParcel: false,
    planMatched: true,
    planHasNorth: false,
  }
  assert.deepEqual(parseListings(Papa.unparse([listing])).listings, [listing])
})

test('same ML # combines clues but conflicting units are never blended', () => {
  const result = parseListings(
    'ML #,Unit,Address,AX1,AY1,Public Remarks\n' +
      'R1,101,Example,1,0,\nr1,101,Example,0,1,\nR1,202,Example,1,1,Other unit\n' +
      'R2,202,Example,1,0,\n,102,Example,1,1,\nR3,103',
  )
  assert.deepEqual(
    [result.total, result.duplicates, result.skipped, result.listings.length],
    [6, 2, 2, 2],
  )
  assert.match(result.listings[0].features, /AX1.*AY1/)
  assert.equal(result.listings[0].remarks, undefined)
  assert.match(result.warnings.join(' '), /冲突/)
})

test('unknown data, tax fields and invalid links cannot provide positive evidence', () => {
  const result = parseListings(
    'ML #;Price;Gross Taxes;Tax Year;Original Price;Floorplan URL;Latitude;ac;AX1\n' +
      'R2;85k;6000;2026;910000;javascript:alert(1);95;maybe;N',
  )
  assert.deepEqual(result.listings, [{ id: 'R2', mode: 'sale' }])
  assert.match(result.warnings.join(' '), /price/)
})

test('monthly rent and rental markers stay separate from residential feature codes', () => {
  const { listings } = parseListings('ML #,Monthly Rent,Type,BB5,AX1\nR3,2600,APTU,Yes,Yes')
  assert.deepEqual(listings, [{ id: 'R3', mode: 'rent', price: 2600, type: 'condo' }])
})

test('rejects missing or ambiguous identity, damaged quotes and empty files', () => {
  assert.throws(() => parseListings(''), /ML #/)
  assert.throws(() => parseListings('Address,Price\n123 Example,300'), /ML #/)
  assert.throws(() => parseListings('ML #,MLS #,Address\nR1,R2,Example'), /多列/)
  assert.throws(() => parseListings('id,Address\n,Example'), /没有可导入/)
  assert.throws(() => parseListings('id,Address\nR1,"Missing quote'), /引号/)
})
