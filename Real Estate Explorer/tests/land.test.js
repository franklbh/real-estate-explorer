import { test } from 'node:test'
import assert from 'node:assert/strict'
import { landReview } from '../src/land.js'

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
