import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFilters, evaluate, readSearch, validateFilters } from '../src/engine.js'

test('strict price and size comparisons preserve fractional listings up to the boundary', () => {
  const row = { type: 'condo', mode: 'sale', price: 1_000_000.01, sqft: 899.99 }
  const result = readSearch('找公寓，预算高于100万，面积低于900尺')
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(result.filters, {
    ...emptyFilters(),
    type: 'condo',
    mode: 'sale',
    minPrice: 1_000_000.01,
    maxSqft: 899.99,
  })
  assert.equal(evaluate(row, result.filters).group, 'match')
  assert.equal(evaluate({ ...row, price: 1_000_000 }, result.filters).group, 'no')
  assert.equal(evaluate({ ...row, sqft: 900 }, result.filters).group, 'no')
  const rental = readSearch('月租小于$1990.01，面积大于900.01尺')
  assert.deepEqual(rental.warnings, [])
  assert.equal(rental.filters.maxPrice, 1990)
  assert.equal(rental.filters.minSqft, 900.02)
  for (const invalid of [{ maxPrice: 1000.001 }, { minSqft: 900.001 }])
    assert.ok(validateFilters(invalid))
})

test('inclusive operators, changed limits and assessment percentages stay independent', () => {
  const previous = { ...emptyFilters(), mode: 'sale', minSqft: 850, maxSqft: 1100, minPrice: 700000 }
  for (const [query, patch] of [
    ['面积上限改为900尺', { maxSqft: 900 }],
    ['不低于900尺，预算不高于100万', { minSqft: 900, maxPrice: 1000000 }],
    ['面积不高于900尺，价格不低于80万', { maxSqft: 900, minPrice: 800000 }],
    ['面积大于等于900尺，预算小于等于100万', { minSqft: 900, maxPrice: 1000000 }],
    ['面积小于等于900尺，预算大于等于80万', { maxSqft: 900, minPrice: 800000 }],
    ['预算高于80万且低于评估价15%', { minPrice: 800000.01, discount: 15 }],
    ['最多两卫，卧室多于2房', { maxBaths: 2, beds: 3 }],
  ]) {
    const result = readSearch(query, previous)
    assert.deepEqual(result.warnings, [], query)
    assert.deepEqual(result.filters, { ...previous, ...patch }, query)
  }
})

test('alternatives cannot quietly become an unrelated minimum or partially apply a new brief', () => {
  const previous = { ...emptyFilters(), cities: ['White Rock'], minSqft: 850, beds: 1 }
  for (const query of [
    '找公寓，2或3房',
    '找公寓，两或者三房',
    'Find a Richmond condo with 2 or 3 bedrooms',
    '1.5 or 2.5 baths',
  ]) {
    const result = readSearch(query, previous)
    assert.ok(result.warnings.length, query)
    assert.deepEqual(result.filters, previous, query)
  }
})

test('numbered room requirements can be added or explicitly released independent of the price', () => {
  const current = { ...emptyFilters(), mode: 'sale', beds: 2, maxBeds: 3, baths: 2 }
  const clear = readSearch('取消2房限制，预算改成300万', current)
  assert.deepEqual(clear.warnings, [])
  assert.deepEqual(clear.filters, { ...current, beds: 0, maxBeds: 0, maxPrice: 3000000 })
  assert.deepEqual(readSearch('两个房间，两个卫生间').filters, { ...emptyFilters(), beds: 2, baths: 2 })
})

test('negated comparisons select inclusive bounds on the intended side for price and size', () => {
  for (const query of [
    '找公寓，预算不可超过90万，面积不应低于900尺',
    'Find a condo, not over $900k and no smaller than 900 sqft',
    'Find a condo not above $900k, not below 900 sqft',
  ]) {
    const { filters, warnings } = readSearch(query)
    assert.deepEqual(warnings, [], query)
    assert.deepEqual(
      filters,
      {
        ...emptyFilters(),
        type: 'condo',
        mode: 'sale',
        maxPrice: 900000,
        minSqft: 900,
      },
      query,
    )
    const row = { type: 'condo', mode: 'sale', price: 900000, sqft: 900 }
    assert.equal(evaluate(row, filters).group, 'match')
    assert.equal(evaluate({ ...row, price: 900000.01 }, filters).group, 'no')
    assert.equal(evaluate({ ...row, sqft: 899.99 }, filters).group, 'no')
  }
  assert.deepEqual(
    readSearch('no lower than $800k, 室内不超1000尺, between two and three beds').filters,
    { ...emptyFilters(), mode: 'sale', minPrice: 800000, maxSqft: 1000, beds: 2, maxBeds: 3 },
  )
})
