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
    '找公寓，地块面积不低于1990 sqft',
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

test('bilingual size and room limits carry from chat into the same inclusive demo result', () => {
  const expected = {
    ...emptyFilters(),
    cities: ['Richmond'],
    mode: 'sale',
    type: 'condo',
    beds: 2,
    maxBeds: 2,
    baths: 1.5,
    maxBaths: 2,
    minSqft: 1018,
    maxSqft: 1086,
  }
  for (const q of [
    '找列治文公寓，恰好两房，一卫半到两卫，室内面积 1,018 至 1,086 平方英尺',
    'Find a Richmond condo with exactly 2 bedrooms, 1.5-2 baths, between 1018 and 1086 sq ft',
  ]) {
    const result = readSearch(q, whiteRock)
    assert.deepEqual(result.warnings, [], q)
    assert.deepEqual(result.filters, expected, q)
    const matched = score(result.filters).filter((r) => r.group === 'match')
    assert.deepEqual(
      matched.map((r) => r.id),
      ['DEMO-103', 'DEMO-109', 'DEMO-110'],
      q,
    )
  }
  const missing = {
    id: 'M',
    city: 'Richmond',
    mode: 'sale',
    type: 'condo',
    beds: 2,
    baths: 2,
    lotSqft: 1050,
  }
  assert.equal(scoreRow(missing, { ...initial(), filters: expected }).group, 'review')
})

test('amounts, assessments, interior square feet and years cannot claim one another’s numbers', () => {
  for (const [q, expected] of [
    ['预算1.025M', { mode: 'sale', maxPrice: 1025000 }],
    ['月租$1,990，900 sqft', { mode: 'rent', maxPrice: 1990, minSqft: 900 }],
    ['找公寓，面积不低于1990 sqft', { mode: 'sale', type: 'condo', minSqft: 1990 }],
    [
      '月租1990-2010，最多两房，至少一个半卫生间，室内1,990到2,010呎，2002年建',
      {
        mode: 'rent',
        minPrice: 1990,
        maxPrice: 2010,
        maxBeds: 2,
        baths: 1.5,
        minSqft: 1990,
        maxSqft: 2010,
        minYear: 2002,
        maxYear: 2002,
      },
    ],
    [
      '2至3卧，恰好2.5卫，八百到一千二百平方尺，预算95到110万，低于2025年估值百分之十五',
      {
        mode: 'sale',
        beds: 2,
        maxBeds: 3,
        baths: 2.5,
        maxBaths: 2.5,
        minSqft: 800,
        maxSqft: 1200,
        minPrice: 950000,
        maxPrice: 1100000,
        assessmentYear: 2025,
        discount: 15,
      },
    ],
    [
      '2+ beds, no more than 2.5 bathrooms, at most 900 ft², under $850K, built after 2001',
      { mode: 'sale', beds: 2, maxBaths: 2.5, maxSqft: 900, maxPrice: 850000, minYear: 2002 },
    ],
  ]) {
    const r = readSearch(q)
    assert.deepEqual(r.warnings, [], q)
    assert.deepEqual(r.filters, { ...emptyFilters(), ...expected }, q)
  }
})

test('changing or clearing room and area bounds preserves unrelated edits and the previous snapshot', () => {
  const prior = {
    ...whiteRock,
    beds: 2,
    maxBeds: 2,
    baths: 1.5,
    maxBaths: 2.5,
    minSqft: 800,
    maxSqft: 1200,
  }
  const saved = structuredClone(prior)
  for (const [q, patch] of [
    ['改成至少三房，其他不变', { beds: 3, maxBeds: 0 }],
    ['室内面积上限改成 1,000 尺', { maxSqft: 1000 }],
    ['取消面积上限，卧室不限', { maxSqft: 0, beds: 0, maxBeds: 0 }],
    ['去掉室内面积，卫浴不限', { minSqft: 0, maxSqft: 0, baths: 0, maxBaths: 0 }],
    [
      'remove bedrooms, clear bathrooms and remove square footage',
      { beds: 0, maxBeds: 0, baths: 0, maxBaths: 0, minSqft: 0, maxSqft: 0 },
    ],
  ]) {
    const r = readSearch(q, prior)
    assert.deepEqual(r.warnings, [], q)
    assert.deepEqual(r.filters, { ...prior, ...patch }, q)
    assert.deepEqual(prior, saved)
  }
})

test('unavailable criteria and malformed or ambiguous quantities do not apply partial updates', () => {
  for (const q of [
    '找白石公寓，三至两房',
    '找公寓，1400–1100 sqft',
    '找独立屋，恰好两点五房',
    'Find a Richmond studio with exactly 0 bedrooms',
    '找白石独立屋，2.25卫',
    'Find a house with a 5,000 sqft lot',
    '找白石独立屋，面积100平方米',
    '找列治文公寓，必须有空调和洗衣机',
    'Find a condo, must have 2 bedrooms and 3 balconies',
    '帮我找独立屋，不要白石',
    '找列治文公寓，不要法拍房',
    '找白石公寓，排除海景',
    '找白石，月租3500，面积不低于900',
    '预算改成-120万',
    '预算改成150万到',
    '预算改成250',
    '找独立屋，预算250万或300万',
    '白石独立屋，Semiahmoo Elementary or Semiahmoo Secondary 学区',
  ]) {
    const result = readSearch(q, whiteRock)
    assert.ok(result.warnings.length, q)
    assert.deepEqual(result.filters, whiteRock, q)
  }
  for (const invalid of [
    { beds: 3, maxBeds: 2 },
    { baths: 2.5, maxBaths: 2 },
    { minSqft: 800, maxSqft: 799 },
    { beds: 1.5 },
    { maxBaths: 2.25 },
    { maxPrice: -1 },
    { minSqft: Infinity },
    { minPrice: NaN },
    { discount: 101 },
  ])
    assert.ok(validateFilters({ ...emptyFilters(), ...invalid }), JSON.stringify(invalid))
  assert.equal(
    validateFilters({ ...emptyFilters(), baths: 0.5, maxBaths: 2.5, minSqft: 500, maxSqft: 500 }),
    '',
  )
})

test('city exclusions stay inside the selected set and school names stay distinct', () => {
  const together = { ...whiteRock, cities: ['White Rock', 'South Surrey'] }
  assert.deepEqual(parseChat('不考虑南素里，其他不变', together), whiteRock)
  assert.deepEqual(parseChat('去掉白石，加上北温', together), {
    ...together,
    cities: ['South Surrey', 'North Vancouver'],
  })
  assert.deepEqual(parseChat('找 White Rock 或 South Surrey 的公寓，不要南素里', together), {
    ...emptyFilters(),
    mode: 'sale',
    type: 'condo',
    cities: ['White Rock'],
  })
  for (const school of ['Semiahmoo Trail Elementary', 'Semiahmoo Elementary', 'Semiahmoo Secondary'])
    assert.deepEqual(parseChat('改成 ' + school + ' 学区', whiteRock), { ...whiteRock, school })
})

test('an explicit year limit edits one side only and invalid refinements retain every prior field', () => {
  const first = readSearch('预算上限改成270万，建造年份下限改成2000年', whiteRock)
  assert.deepEqual(first.warnings, [])
  assert.deepEqual(first.filters, { ...whiteRock, maxPrice: 2700000, minYear: 2000 })
  const next = readSearch('年份上限改成2007年', first.filters)
  assert.deepEqual(next.filters, { ...first.filters, maxYear: 2007 })
  assert.deepEqual(parseChat('取消年份上限', next.filters), { ...next.filters, maxYear: 0 })
  assert.deepEqual(parseChat('建造年份下限不限', next.filters), { ...next.filters, minYear: 0 })
  for (const query of ['年份下限改成2010年', '不要2005年以前的', '2005年以前的不要']) {
    const r = readSearch('预算改成280万，' + query, next.filters)
    assert.ok(r.warnings.length, query)
    assert.deepEqual(r.filters, next.filters, query)
  }
})

test('an assessment discount cannot be inferred from an opposite comparison or a price ratio', () => {
  for (const query of [
    '价格比评估价高15%',
    '评估价比挂牌价低15%',
    '估价低于售价15%',
    '挂牌价没有低于估值15%',
    '低于估值少于15%',
    'assessed value 15% lower than list price',
    '15% below asking price vs assessment',
    '低于估价10%，可以超过百分之二十',
    '不低于评估价15%',
    '挂牌价是评估价的85%',
    '15% higher than assessed value',
    'listed at 85% of the assessment',
    'under 85% of assessed value',
    '低于2026年BC Assessment的85%',
  ]) {
    const result = readSearch('预算改成270万，' + query, whiteRock)
    assert.ok(result.warnings.length, query)
    assert.deepEqual(result.filters, whiteRock, query)
  }
  for (const query of ['挂牌价比评估价至少低15%', 'at least 15% below assessed value']) {
    assert.deepEqual(parseChat(query, whiteRock), { ...whiteRock, discount: 15 }, query)
  }
  const prior = { ...whiteRock, discount: 10 }
  assert.deepEqual(parseChat('.5% below assessment', prior), { ...prior, discount: 0.5 })
  const unclear = readSearch('改成比评估价低两成，预算270万', prior)
  assert.ok(unclear.warnings.length)
  assert.deepEqual(unclear.filters, prior)
})

test('required and optional features stay separate in a mixed clause', () => {
  for (const query of [
    '找列治文公寓，最好有海景但空调必须有',
    'Find a Richmond condo, preferably ocean view but AC is a must',
    'Find a Richmond condo, ocean view optional and AC required',
    'Find a Richmond condo with AC and optional ocean views',
  ]) {
    const { filters, warnings } = readSearch(query, whiteRock)
    assert.deepEqual(warnings, [], query)
    assert.deepEqual(
      filters,
      {
        ...emptyFilters(),
        type: 'condo',
        mode: 'sale',
        cities: ['Richmond'],
        ocean: true,
        ac: true,
        preferences: ['ocean'],
      },
      query,
    )
    const row = { id: 'A', mode: 'sale', type: 'condo', city: 'Richmond', ac: false, ocean: false }
    assert.equal(scoreRow(row, { ...initial(), filters }).group, 'no')
    const relaxed = parseChat('AC not required', filters)
    assert.deepEqual(relaxed, { ...filters, ac: false })
    assert.equal(scoreRow(row, { ...initial(), filters: relaxed }).group, 'match')
  }
  for (const query of ['空调或海景', '空调、海景二选一', 'AC or ocean views', 'avoid north facing']) {
    const r = readSearch('Find a condo with ' + query, whiteRock)
    assert.ok(r.warnings.length, query)
    assert.deepEqual(r.filters, whiteRock, query)
  }
})
