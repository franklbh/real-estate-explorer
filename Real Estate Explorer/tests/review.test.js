import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { appendBatch, parseListings } from '../src/import.js'
import {
  initial,
  appendDecisions,
  decision,
  identity,
  scoreRow,
  mediaSummary,
  sheet,
} from '../src/model.js'
import { reviewQueue } from '../src/review.js'
import { report } from '../src/report.js'

function score(listings, filters) {
  const s = initial(null)
  Object.assign(s.filters, filters)
  return listings.map((r, i) => scoreRow({ id: 'X' + i, type: 'condo', ...r }, s))
}

test('Review queue shares required checks with reports, keeps unknowns and respects Exposure-only admission', () => {
  const rows = score(
    [
      { ac: true },
      { ac: true, exposure: 'North' },
      { ac: true, exposure: 'South' },
      { photoCount: 9 },
      { planCount: 1, ac: true },
      { exposure: 'S', planDirection: 'E', ac: true },
      { planUrl: 'https://example.org/plan', features: 'Heat pump' },
    ],
    { directions: ['S'], ac: true, ocean: true, preferences: ['ocean'] },
  )
  assert.deepEqual(
    rows.map((r) => r.group),
    ['review', 'no', 'match', 'unknown', 'review', 'review', 'review'],
  )
  const { items, counts } = reviewQueue(rows)
  assert.deepEqual(
    items.map((i) => i.row.id),
    ['X4', 'X5', 'X0', 'X6', 'X3'],
  )
  assert.equal(counts.get('只差一项'), 3)
  assert.equal(counts.get('有图纸或链接'), 2)
  assert.equal(counts.get('来源冲突'), 1)
  assert.equal(counts.get('暂无资料'), 1)
  assert.equal(counts.get('朝向'), 5)
  assert.equal(counts.get('户内 A/C'), 2)
  assert.ok(!counts.has('海景'))
  assert.match(rows[2].checks[0].detail, /仅有 Exposure/)
  assert.deepEqual(reviewQueue(score([{}], {})).items, [])
  const s = initial(null)
  Object.assign(s.filters, { minPrice: 500000, maxPrice: 600000 })
  const row = scoreRow({ id: 'P' }, s)
  assert.deepEqual(
    row.needs.map((c) => c.key),
    ['price'],
  )
  assert.equal(report([row], s.filters, false).review[0].label, '挂牌价')
  assert.equal(reviewQueue([row]).counts.get('只差一项'), 1)
})

test('One price unlocks budget and discount only if assessment details are complete', () => {
  const filters = { mode: 'sale', maxPrice: 1000000, discount: 15, assessmentYear: 2026 }
  const listing = { mode: 'sale', assessed: 1100000, assessmentYear: 2026 }
  const [ready, otherYear, multi] = score(
    [listing, { ...listing, assessmentYear: 2025 }, { ...listing, multiParcel: true }],
    filters,
  )
  assert.deepEqual(
    ready.needs.map((c) => c.key),
    ['price'],
  )
  for (const row of [otherYear, multi])
    assert.deepEqual(
      row.needs.map((c) => c.key),
      ['price', 'discount'],
    )
  const queue = reviewQueue([ready, otherYear, multi])
  assert.equal(queue.counts.get('只差挂牌价'), 1)
  assert.equal(queue.counts.get('只差一项'), 1)
  const [rental] = score([{ mode: 'rent' }], { mode: 'rent', maxPrice: 2800 })
  assert.deepEqual(
    rental.needs.map((c) => c.label),
    ['月租'],
  )
})

test('Photo captions are only leads for cooling and ocean, not proof, directions or generic private notes', () => {
  const listing = parseListings(
    'ML #,Public Photo Caption,Private Photo Caption,PicCount,Assoc Doc,Floorplan URL\nX,In-suite AC. Living room faces south. Ocean view from living room.,private material,0,,https://example.org/plan',
  ).listings[0]
  const [row] = score([listing], { ac: true, ocean: true, directions: ['S'] })
  assert.equal(row.group, 'review')
  for (const check of row.checks) {
    assert.equal(check.status, 'unknown')
    assert.equal(check.hasLead, check.key !== 'directions')
  }
  assert.equal(mediaSummary(row), '图纸链接 · 照片 0 · 有公开照片说明')
  const csv = sheet([row])
  assert.doesNotMatch(csv, /private material|example\.org/)
  const exported = Papa.parse(csv, { header: true }).data[0]
  assert.match(exported['Checks'], /公开照片说明/)
  assert.equal(exported['Media Availability'], mediaSummary(row))
  assert.equal(exported['Review Items'], row.needs.map((c) => c.label).join(' | '))
  const more = score(
    [
      { photoCaption: 'No in-suite AC.' },
      { photoCount: 50 },
      { planCount: 1 },
      { docCount: 2 },
      { photoCaption: 'City sky' },
    ],
    { ac: true },
  )
  assert.deepEqual(
    more.map((r) => r.group),
    ['review', 'unknown', 'unknown', 'unknown', 'unknown'],
  )
})

test('Appending conflicting textual evidence clears the relevant decisions without losing school verification', () => {
  const s = initial(null)
  s.batch = parseListings('ML #,Address,City,Type\nX1,5 Test Road,Richmond,Condo')
  Object.assign(s.filters, { directions: ['S'], ac: true, school: 'Example Secondary' })
  const raw = s.batch.listings[0]
  const uid = identity(raw)
  s.manual[uid] = Object.fromEntries(
    ['directions', 'school', 'ac'].map((k) => [decision(k, s.filters), 'yes']),
  )
  const add = (header, values) =>
    appendBatch(s.batch, parseListings('ML #,Address,' + header + '\nX1,5 Test Road,' + values)).batch
  const media = add('PicCount,Floor Plans Count', '4,1')
  assert.deepEqual(appendDecisions(s, media), s.manual)
  const caption = add('Public Photo Caption', 'No in-suite AC.')
  const after = scoreRow(caption.listings[0], { ...s, manual: appendDecisions(s, caption) })
  assert.deepEqual(after.override, { school: 'yes', directions: 'yes' })
  assert.equal(after.group, 'review')
  const other = add('Public Remarks,Exposure', 'No in-suite AC.,North')
  const manual = appendDecisions(s, other)
  const row = scoreRow(other.listings[0], { ...s, manual })
  assert.deepEqual(row.override, { school: 'yes' })
  assert.equal(row.group, 'no')
  assert.equal(reviewQueue([row]).items.length, 0)
})

test('333 units at the same address, reversed files, pagination-independent CSV and partial manual decisions', () => {
  const ids = Array.from({ length: 333 }, (_, i) => i + 1)
  const ordinary = [
    'ML #,Address,City,Status,List Price,Type,FlrPlnCt,PicCount',
    ...ids.map((n) =>
      ['X' + n, n + ' 700 Example Road', 'Richmond', 'A', 750000, 'APTU', n % 2, n].join(','),
    ),
  ].join('\n')
  const custom = [
    'ML #\tStreet Name\tCity\tStatus\tList Price\tTypeDwel\tUnit AIRCO\tFaces S\tFaces SE',
    ...ids
      .reverse()
      .map((n) =>
        ['X' + n, 'EXAMPLE', 'Richmond', 'Active', 750000, 'APTU', n % 3 ? '540' : '', '', ''].join(
          '\t',
        ),
      ),
  ].join('\n')
  const batch = parseListings(custom, ordinary)
  const s = initial(null)
  Object.assign(s.filters, { directions: ['S'], ac: true })
  for (const r of batch.listings) {
    const n = Number(r.id.slice(1))
    assert.equal(r.photoCount, n)
    assert.equal(r.planCount, n % 2)
    assert.equal(r.address, n + ' 700 Example Road')
    if (n % 4 === 0) s.manual[identity(r)] = { [decision('directions', s.filters)]: 'no' }
  }
  const { items, counts } = reviewQueue(batch.listings.map((r) => scoreRow(r, s)))
  assert.equal(items.length, 250)
  assert.equal(counts.get('有图纸或链接'), 167)
  assert.equal(counts.get('暂无资料'), 84)
  const data = Papa.parse(sheet(items.map((i) => i.row)), { header: true }).data
  assert.equal(new Set(data.map((r) => r['ML #'])).size, 250)
  assert.ok(data.every((r) => r['Review Items'].includes('朝向') && r['Checks'].includes('[unknown]')))
})
