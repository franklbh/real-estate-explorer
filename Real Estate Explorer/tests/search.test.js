import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyFilters, parseChat, readSearch, validateFilters } from '../src/engine.js'
import { initial, scoreRow, countsOf, moves } from '../src/model.js'
import { report } from '../src/report.js'
import { demo } from '../src/demo.js'

const brief =
  '帮我找一套在白石的独立屋，预算是两百五十万以内，要求 semiahmoo 学区，房子必须是在一九九零年到二零一零年之间建成的。'
const initialFilters = initial().filters
const whiteRock = {
  ...emptyFilters(),
  cities: ['White Rock'],
  type: 'house',
  mode: 'sale',
  school: 'Semiahmoo Secondary',
  maxPrice: 2500000,
  minYear: 1990,
  maxYear: 2010,
}
const score = (filters) => demo.map((r) => scoreRow(r, { ...initial(), filters }))

test('a standalone search drops the old condo, bedrooms, cooling and exposure constraints', () => {
  const previous = structuredClone(initialFilters)
  for (const q of [
    brief,
    'Find me a house in White Rock under $2.5M, Semiahmoo Secondary catchment, built between 1990 and 2010.',
    '白石独立屋 250万以内 1990-2010年建 Semiahmoo 学区',
    '帮我找一个白石的学区房，Semiahmoo Secondary，最多250万的独立屋，建造年份 1990 到 2010',
  ]) {
    const r = readSearch(q, previous)
    assert.deepEqual(r.warnings, [], q)
    assert.equal(r.fresh, true, q)
    assert.deepEqual(r.filters, whiteRock, q)
  }
  assert.deepEqual(previous, initialFilters)
  assert.deepEqual(parseChat('帮我找一套白石的独立屋，2000年之前建成', previous), {
    ...emptyFilters(),
    cities: ['White Rock'],
    mode: 'sale',
    type: 'house',
    maxYear: 1999,
  })
})

test('explain is read-only and reconciles every row from the actual demo batch', () => {
  const filters = parseChat(brief, initialFilters)
  const rows = score(filters)
  assert.deepEqual(countsOf(rows), { all: 2, match: 0, review: 2, unknown: 0, no: 25 })
  assert.deepEqual(
    rows.filter((r) => r.group === 'review').map((r) => r.address),
    ['1336 Beachwood Lane', '1402 Oceanbank St'],
  )
  const result = report(rows, filters, true)
  assert.match(result.explanation, /4 套.*White Rock/)
  assert.match(result.explanation, /建造年份 2 套/)
  assert.match(result.explanation, /学区 1 套/)
  assert.match(result.explanation, /Baywood Crescent.*\$190,000/)
  assert.match(result.explanation, /Pacific Ridge Dr.*\$390,000/)
  assert.deepEqual(
    result.reasons.map((r) => [r.key, r.count]),
    [
      ['cities', 23],
      ['maxPrice', 2],
    ],
  )
  assert.deepEqual(
    result.review.map((r) => [r.key, r.count]),
    [
      ['yearBuilt', 2],
      ['school', 1],
    ],
  )
  assert.equal([...result.review[1].items][0].address, '1336 Beachwood Lane')
  for (const q of [
    '只有这一套房子吗？其他的房子呢？',
    'Why only one result?',
    '其他房子为什么被筛掉了？',
  ]) {
    const answer = readSearch(q, filters)
    assert.equal(answer.explain, true, q)
    assert.deepEqual(answer.filters, whiteRock)
  }
})

test('adjustments preserve all other requirements and permit explicit overrides', () => {
  const more = parseChat('预算改成270万，其他不变', whiteRock)
  assert.deepEqual(more, { ...whiteRock, maxPrice: 2700000 })
  assert.deepEqual(
    moves(score(whiteRock), score(more)).added.map((r) => r.address),
    ['1489 Baywood Crescent'],
  )
  assert.deepEqual(parseChat('学区不变，加上 South Surrey 能多看哪几套？', more), {
    ...more,
    cities: ['White Rock', 'South Surrey'],
  })
  assert.deepEqual(parseChat('取消建造年份', more), { ...more, minYear: 0, maxYear: 0 })
  assert.deepEqual(parseChat('预算改到 270 万', whiteRock, 'new'), {
    ...emptyFilters(),
    mode: 'sale',
    maxPrice: 2700000,
  })
  assert.deepEqual(parseChat('帮我找白石的独立屋', more, 'refine'), more)
  assert.deepEqual(parseChat('改成出租', more), { ...more, mode: 'rent', maxPrice: 0 })
  assert.deepEqual(parseChat('改成出租，月租 3800 以内', more), {
    ...more,
    mode: 'rent',
    maxPrice: 3800,
  })
  const legacy = { ...initialFilters }
  for (const key of ['minPrice', 'minYear', 'maxYear']) delete legacy[key]
  assert.deepEqual(parseChat(brief, legacy), whiteRock)
})

test('separates price ranges, dates and assessment from other numeric requirements', () => {
  for (const query of [
    '预算200-250万',
    '预算两百到两百五十万',
    '200万至250万',
    'between $2M and $2,500,000',
    'from $2 million to $2.5M',
    '预算下限200万，上限250万',
  ]) {
    const { filters, warnings } = readSearch(query)
    assert.deepEqual(warnings, [], query)
    assert.deepEqual(
      filters,
      { ...emptyFilters(), mode: 'sale', minPrice: 2000000, maxPrice: 2500000 },
      query,
    )
  }
  const discount = parseChat('找白石独立屋，建造年份1990-2010，低于2026年估价百分之十五')
  assert.deepEqual(discount, {
    ...emptyFilters(),
    mode: 'sale',
    type: 'house',
    cities: ['White Rock'],
    discount: 15,
    assessmentYear: 2026,
    minYear: 1990,
    maxYear: 2010,
  })
  assert.deepEqual(parseChat('3500-4000，月租，1990年以后建，2房2卫'), {
    ...emptyFilters(),
    mode: 'rent',
    minPrice: 3500,
    maxPrice: 4000,
    minYear: 1991,
    beds: 2,
    baths: 2,
  })
  assert.deepEqual(parseChat('建于1990，2010年评估价低15%', whiteRock), {
    ...whiteRock,
    minYear: 1990,
    maxYear: 1990,
    assessmentYear: 2010,
    discount: 15,
  })
})

test('an unsupported requirement or invalid range never partially applies the rest', () => {
  for (const request of [
    '帮我找独立屋，预算250万，建造年份2010-1990',
    '预算下限调到300万',
    '帮我找列治文公寓，必须有2个车位',
    '找列治文公寓，必须有洗衣机',
    '找独立屋，预算150万，客厅必须朝南',
    '找公寓，后院朝东',
    '找Richmond公寓，不能是法拍房',
    '找Richmond公寓，不要朝北',
    '找独立屋，离高速至少500米',
    '帮我找有海景的公寓或独立屋',
    '找白石公寓，指定未知学区',
    '帮我找Richmond公寓，低于评估价150%',
    '找公寓，面积不低于1990 sqft',
    '帮我找月租$3500的公寓，低于评估价15%',
  ]) {
    const r = readSearch(request, whiteRock)
    assert.ok(r.warnings.length, request)
    assert.deepEqual(r.filters, whiteRock, request)
  }
  assert.ok(validateFilters({ ...whiteRock, minYear: 2011 }))
  assert.ok(validateFilters({ ...whiteRock, maxYear: 204 }))
  assert.ok(validateFilters({ ...whiteRock, minPrice: 3000000 }))
})

test('report never attributes exclusion to a preference or counts a listing twice', () => {
  const filters = {
    ...emptyFilters(),
    directions: ['S'],
    preferences: ['directions'],
    ac: true,
    ocean: true,
  }
  const state = { ...initial(), filters }
  const rows = [
    { id: 'A', type: 'condo', exposure: 'N', ac: false, ocean: false },
    { id: 'B', type: 'condo', exposure: 'N', ac: true, ocean: true },
    { id: 'C', type: 'condo', exposure: 'N' },
  ].map((row) => scoreRow(row, state))
  const result = report(rows, filters, false)
  assert.deepEqual(
    result.reasons.map((r) => [r.key, r.count]),
    [['ac', 1]],
  )
  assert.match(result.explanation, /本批共 3 套/)
  assert.match(result.counts, /1 套已符合.*1 套暂无资料/)
})

test('review tasks merge missing price bounds, flag conflicts and skip preferences', () => {
  const filters = {
    ...emptyFilters(),
    minPrice: 500000,
    maxPrice: 800000,
    directions: ['S'],
    preferences: ['ac'],
    ac: true,
  }
  const rows = [
    scoreRow({ id: 'A', type: 'condo', exposure: 'S', planDirection: 'E' }, { ...initial(), filters }),
  ]
  const result = report(rows, filters, false)
  assert.equal(result.stats.review, 1)
  assert.deepEqual(
    result.review.map((r) => [r.key, r.count]),
    [
      ['price', 1],
      ['directions', 1],
    ],
  )
})

test('removing a feature cannot accidentally erase the city and property type in the same brief', () => {
  for (const query of [
    '帮我找白石独立屋不需要空调',
    '找白石独立屋 空调不限',
    'Find a White Rock house without A/C',
  ]) {
    assert.deepEqual(
      parseChat(query, initialFilters),
      { ...emptyFilters(), cities: ['White Rock'], type: 'house', mode: 'sale' },
      query,
    )
  }
  const two = parseChat('找白石加上南素里的独立屋，300万，1990到2010年', initialFilters)
  assert.deepEqual(two, {
    ...whiteRock,
    cities: ['White Rock', 'South Surrey'],
    maxPrice: 3000000,
    school: '',
  })
})
