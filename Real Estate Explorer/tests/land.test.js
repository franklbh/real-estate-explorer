import { test } from 'node:test'
import assert from 'node:assert/strict'
import { landReview } from '../src/land.js'
import { parseListings } from '../src/import.js'

const lot = { city: 'Burnaby', type: 'house', zone: 'R1', lotSqft: 7500 }
test('Burnaby R1 screen respects municipality, zoning, lot and transit checks', () => {
  assert.equal(landReview({ ...lot, city: 'Surrey' }), null)
  assert.equal(landReview({ ...lot, zone: 'R10' }), null)
  assert.match(landReview({ ...lot, zoneHint: 'P1' }).title, /分区/)
  assert.match(landReview({ ...lot, multiParcel: true }).title, /地块/)
  assert.match(landReview({ ...lot, type: 'condo' }).title, /地块/)
  assert.match(landReview({ ...lot, lotSqft: 0 }).title, /缺少/)
  assert.match(landReview({ ...lot, lotSqft: 2500, ftna: true }).title, /3 户/)
  assert.match(landReview({ ...lot, lotSqft: 3014 }).title, /临界/)
  assert.match(landReview({ ...lot, ftna: false }).title, /4 户/)
  assert.match(landReview({ ...lot, ftna: true }).title, /^6 户/)
  assert.match(landReview({ ...lot, ftnaHint: true }).title, /另查/)
})

test('R1 distinguishes map evidence, invalid areas and both area thresholds', () => {
  const mapped = { ...lot, city: '本那比, B.C.', zone: undefined, zoneHint: 'R-1' }
  assert.match(landReview(mapped).detail, /仅来自地图/)
  assert.equal(landReview({ ...lot, zone: 'R1-' }), null)
  for (const lotSqft of [null, Infinity, NaN, -1, '5000'])
    assert.match(landReview({ ...lot, lotSqft }).title, /缺少/)
  const review = (sqm) => landReview({ ...lot, lotSqft: sqm / 0.09290304, ftna: true }).title
  for (const sqm of [279.99, 280, 280.01, 280.99, 281, 281.01]) assert.match(review(sqm), /临界/)
  assert.match(review(279.8), /3 户/)
  assert.match(review(280.5), /4 户/)
  assert.match(review(281.2), /6 户/)
})

test('an uncertain parcel or invalid PID in a CSV keeps the lot estimate pending', () => {
  const { listings } = parseListings(
    'ML #,City,Type,Zoning,Lot SqFt,Multi Parcel,PID\n' +
      'A,Burnaby,House,R1,7000,Unknown,\nB,Burnaby,House,R1,7000,,123\nC,Burnaby,House,R1,7000,No,',
  )
  assert.match(landReview(listings[0]).title, /先核实地块/)
  assert.match(landReview(listings[1]).title, /先核实地块/)
  assert.match(landReview(listings[2]).title, /4 户/)
})
