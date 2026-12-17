import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate, readSearch } from '../src/engine.js'
import { appendBatch, parseListings } from '../src/import.js'
import { initial, scoreRow, sorted } from '../src/model.js'
import { taxBatch } from '../src/taxJoin.js'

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
const sheetWith = (header, first, second) =>
  standard
    .split('\r\n')
    .map((row, i) => row + ',' + [header, first, second][i])
    .join('\r\n')
const rejectPair = (a, b) => {
  assert.throws(() => parseListings(a, b), /不一致|无效/)
  assert.throws(() => parseListings(b, a), /不一致|无效/)
}

test('media aliases retain zero counts and public captions only offer review leads', () => {
  const url = 'https://example.test/Plan.pdf'
  const caption = 'In-suite air conditioning, south-facing living room and ocean views.'
  for (const names of [
    [
      'Floor Plans Count',
      'Associated Document Count',
      'Picture Count',
      'Floorplan URL',
      'Public Photo Caption',
    ],
    ['FlrPlnCt', 'Assoc Doc', 'PicCount', 'URL 3', 'Public Photo Description'],
    [
      'Floor Plan Count',
      'Associated Documents Count',
      'Photos Count',
      'Floor Plan Link',
      'Public Photo Caption',
    ],
    ['planCount', 'docCount', 'photoCount', 'planUrl', 'photoCaption'],
  ]) {
    const batch = parseListings(
      tsv([
        ['ML #', ...names],
        ['X1', '0', '2', '14', url, caption],
      ]),
    )
    assert.deepEqual(batch.invalidCounts, {})
    assert.deepEqual(batch.listings, [
      {
        id: 'X1',
        mode: 'sale',
        planCount: 0,
        docCount: 2,
        photoCount: 14,
        planUrl: url,
        photoCaption: caption,
      },
    ])
    const [row] = batch.listings
    for (const key of ['ac', 'ocean']) {
      const result = evaluate(row, { [key]: true })
      assert.equal(result.group, 'review')
      assert.match(result.checks[0].source, /公开照片说明/)
    }
    assert.equal(evaluate(row, { directions: ['S'] }).checks[0].status, 'unknown')
  }
})

test('missing media, malformed counts and non-public captions never become evidence', () => {
  const batch = parseListings(
    'ML #,FlrPlnCt,Assoc Doc,Photo Count,URL 3,Photo Caption,Private Photo Caption,内部 Public Photo Description\n' +
      'X1,,null,N/A,?,IGNORE-ME,IGNORE-ME,IGNORE-ME\n' +
      'X2,-1,0.5,9007199254740992,http://example.test/plan,,,\n' +
      'X3,1e3,2 docs,Yes,broken,,,',
  )
  assert.deepEqual(batch.invalidCounts, { planCount: 2, docCount: 2, photoCount: 2, planUrl: 2 })
  assert.deepEqual(
    batch.listings,
    ['X1', 'X2', 'X3'].map((id) => ({ id, mode: 'sale' })),
  )
  assert.ok(!batch.columns.includes('photoCaption'))
  assert.doesNotMatch(JSON.stringify(batch), /IGNORE-ME/)
})

test('paired media follows ML # in either order and preserves invalid counts from both files', () => {
  const sheet = sheetWith(
    'FlrPlnCt,Assoc Doc,PicCount,URL 3,Public Photo Description',
    '0,3,24,https://example.test/Plan,Private patio',
    '1,?,bad,,',
  )
  const extra = tsv([
    [...fields, 'Photo Count', 'Floor Plan Link'],
    [...unit2, '-1', 'https://example.test/Other'],
    [...unit1, '24', ''],
  ])
  const batch = parseListings(sheet, extra)
  assert.deepEqual(parseListings(extra, sheet), batch)
  assert.deepEqual(batch.invalidCounts, { photoCount: 2 })
  assert.match(batch.warnings.join(' '), /普通 CSV.*照片数/)
  const [second, first] = batch.listings
  for (const key of ['planCount', 'docCount', 'photoCount', 'planUrl', 'photoCaption'])
    assert.equal(batch.columns.filter((name) => name === key).length, 1, key)
  assert.equal(first.id, 'X1')
  assert.equal(first.planCount, 0)
  assert.equal(first.docCount, 3)
  assert.equal(first.photoCount, 24)
  assert.equal(first.photoCaption, 'Private patio')
  assert.equal(first.planUrl, 'https://example.test/Plan')
  assert.equal(second.planUrl, 'https://example.test/Other')
  assert.equal(second.planCount, 1)
  assert.equal(second.photoCount, undefined)
  assert.equal(second.docCount, undefined)
  assert.equal(second.photoCaption, undefined)
  rejectPair(sheet, extra.replace('24', '0'))
  rejectPair(sheet.replace('bad,,', 'bad,https://example.test/other,'), extra)
})

test('pairing never reopens blocked or completed assessment records, in either file order', () => {
  const incoming = 'PID,Actual Total,Assessment Year\n001100001,1090000,2026'
  for (const [headers, values, blank] of [
    ['Multi Parcel', 'Yes', ''],
    ['Assessment Matched', 'No', ''],
    ['Actual Total,Assessment Year', '1000000,2025', ','],
  ]) {
    const sheet = sheetWith('PID,' + headers, '001100001,' + values, '001100002,' + blank)
    const paired = parseListings(sheet, custom)
    assert.deepEqual(parseListings(custom, sheet), paired)
    const plain = parseListings(sheet)
    for (const key of ['multiParcel', 'assessmentMatched', 'assessed', 'assessmentYear'])
      assert.equal(paired.listings[1][key], plain.listings[0][key], key)
    for (const batch of [plain, paired]) {
      const tax = taxBatch(batch.listings)
      assert.deepEqual(tax.pendingPids, ['001100002'], headers)
      assert.deepEqual(tax.preview(incoming).patches, [], headers)
    }
  }
})

test('paired imports retain sole-source PIDs and suppress mismatched or unoriented plans', () => {
  const sheet = sheetWith('PID,planMatched,planHasNorth', '001100001,No,Yes', '001100002,Yes,No')
  const withPlans = tsv([
    [...fields, 'planDirection'],
    [...unit2, 'W'],
    [...unit1, 'W'],
  ]).replaceAll(/001-100-00[12]/g, '')
  const batch = parseListings(sheet, withPlans)
  assert.deepEqual(parseListings(withPlans, sheet), batch)
  assert.deepEqual(taxBatch(batch.listings).pendingPids, ['001100002', '001100001'])
  for (const row of batch.listings) {
    assert.equal(row.planDirection, 'W')
    assert.equal(evaluate(row, { directions: ['S', 'SE'] }).group, 'match')
  }
})

test('paired imports refuse inconsistent IDs, conflicting flags and split assessment pairs', () => {
  rejectPair(sheetWith('PID', '001100002', ''), custom)
  rejectPair(standard, custom.replace('001-100-001', 'broken'))
  for (const [first, last, a, b] of [
    ['Multi Parcel', 'Multi Parcel', 'Yes', 'No'],
    ['Assessment Matched', 'Assessment Matched', 'No', 'Yes'],
    ['planHasNorth', 'planHasNorth', 'No', 'Yes'],
    ['planMatched', 'planMatched', 'No', 'Yes'],
    ['Actual Total', 'Actual Total', '900000', '910000'],
    ['Assessment Year', 'Assessment Year', '2026', '2025'],
    ['Actual Total', 'Assessment Year', '900000', '2026'],
    ['Assessment Year', 'Actual Total', '2026', '900000'],
  ])
    rejectPair(
      sheetWith(first, a, ''),
      tsv([
        [...fields, last],
        [...unit2, ''],
        [...unit1, b],
      ]),
    )
})

test('appending fills missing media without overwriting zero or merging conflicting links', () => {
  const input = (values) =>
    parseListings('ML #,Address,planCount,planUrl,docCount\nX1,100 Example,' + values)
  const first = input(',,')
  const filled = appendBatch(first, input('0,https://example.test/Plan,'))
  assert.equal(filled.updated, 1)
  assert.equal(filled.batch.listings[0].planCount, 0)
  for (const conflict of ['1,,3', ',https://example.test/plan,3']) {
    const result = appendBatch(filled.batch, input(conflict))
    assert.equal(result.conflicts, 1)
    assert.equal(result.updated, 0)
    assert.deepEqual(result.batch.listings, filled.batch.listings)
  }
})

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
