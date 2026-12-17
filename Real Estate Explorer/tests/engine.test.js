import test from 'node:test'
import assert from 'node:assert/strict'
import { assessGap, emptyFilters, evaluate, parseChat } from '../src/engine.js'

const richmond = {
  city: 'Richmond',
  type: 'condo',
  mode: 'sale',
  price: 1_000_000,
  beds: 2,
  baths: 2,
}
const pilot = {
  ...emptyFilters(),
  cities: ['Richmond'],
  type: 'condo',
  mode: 'sale',
  maxPrice: 1_000_000,
  beds: 2,
  baths: 2,
  directions: ['S', 'SE'],
  ac: true,
}
const status = (listing, filters) => evaluate(listing, filters).checks[0].status

test('documented Richmond pilot works in Chinese and English', () => {
  for (const text of [
    'Richmond 在售 Condo，100 万加元以内，两房、至少两卫，客厅朝南或东南，户内有 A/C',
    '列治文出售公寓，一百万以内，两室两卫，客厅朝南或东南，有空调',
    'Richmond condo for sale under $1M, 2 bedrooms 2 baths, south or southeast facing, in-suite AC',
  ])
    assert.deepEqual(parseChat(text), pilot)
})

test('chat edits preserve hand-edited constraints and leave the original intact', () => {
  const initial = parseChat('Richmond 两房，100 万以内，客厅朝南，有空调')
  const handEdited = { ...initial, maxPrice: 1_100_000 }
  const followup = parseChat('东南也可以', handEdited)
  assert.deepEqual(followup, { ...handEdited, directions: ['S', 'SE'] })
  assert.deepEqual(handEdited.directions, ['S'])
  assert.deepEqual(parseChat('不要东南', followup), handEdited)
  assert.deepEqual(parseChat('预算改成 $1,200,000', followup), { ...followup, maxPrice: 1_200_000 })
  assert.deepEqual(parseChat('换成北向，去掉空调', followup), {
    ...followup,
    directions: ['N'],
    ac: false,
  })
  assert.deepEqual(parseChat('有没有停车位？', followup), followup)
  assert.deepEqual(parseChat('清空条件', followup), emptyFilters())
})

test('White Rock catchment expansion keeps pricing and school, South Surrey is a city', () => {
  const house = parseChat('White Rock 独立屋、挂牌价不超过 300 万、Semiahmoo Secondary 学区，后院东西向')
  assert.deepEqual(house, {
    ...emptyFilters(),
    cities: ['White Rock'],
    type: 'house',
    mode: 'sale',
    maxPrice: 3_000_000,
    school: 'Semiahmoo Secondary',
    directions: ['E', 'W'],
  })
  const plus = parseChat('预算和学区不变，加上 South Surrey 能多看哪几套？', house)
  assert.deepEqual(plus, { ...house, cities: ['White Rock', 'South Surrey'] })
  assert.deepEqual(parseChat('改成北温或西温', house), {
    ...house,
    cities: ['North Vancouver', 'West Vancouver'],
  })
})

test('rental, pricing, assessment and specialized filters', () => {
  assert.deepEqual(parseChat('Burnaby townhouse for rent under $3,500, 3 bed 2.5 bath'), {
    ...emptyFilters(),
    cities: ['Burnaby'],
    mode: 'rent',
    type: 'townhouse',
    maxPrice: 3500,
    beds: 3,
    baths: 2.5,
  })
  assert.deepEqual(
    parseChat('低于 2026 年 BC 评估价 15%，最好海景，法拍房，私人码头，分区 RS-1，有开发潜力'),
    {
      ...emptyFilters(),
      mode: 'sale',
      assessmentYear: 2026,
      discount: 15,
      ocean: true,
      foreclosure: true,
      dock: true,
      zone: 'RS-1',
      development: true,
      preferences: ['ocean'],
    },
  )
  assert.equal(parseChat('15% below 2026 BC Assessment').discount, 15)
  assert.equal(parseChat('改成 950k').maxPrice, 950000)
  assert.equal(parseChat('预算1.1M').maxPrice, 1_100_000)
})

test('negative and optional clauses never create unintended mandatory filters', () => {
  assert.equal(parseChat('不想要海景').ocean, false)
  assert.equal(parseChat('空调不要求', pilot).ac, false)
  assert.equal(parseChat('no air conditioning', pilot).ac, false)
  assert.deepEqual(parseChat('Richmond condo without A/C'), {
    ...emptyFilters(),
    cities: ['Richmond'],
    type: 'condo',
  })
  assert.deepEqual(parseChat('最好有海景，客厅必须朝南').preferences, ['ocean'])
  assert.deepEqual(parseChat('客厅朝南最好有空调').preferences, ['ac'])
  assert.deepEqual(parseChat('必须有海景', parseChat('最好有海景')).preferences, [])
})

test('single Exposure meets the pilot rule with a caution, URL alone proves nothing', () => {
  const listing = {
    ...richmond,
    exposure: 'South',
    remarks: 'In-suite air conditioning.',
    planUrl: 'https://example.test/',
  }
  const result = evaluate(listing, pilot)
  assert.equal(result.group, 'match')
  assert.match(
    result.checks.find((c) => c.key === 'directions').detail,
    /仅有 Exposure，客厅朝向未经交叉验证/,
  )
  assert.equal(evaluate({ ...listing, exposure: '' }, pilot).group, 'review')
  assert.equal(evaluate({ ...listing, exposure: 'South East' }, { directions: ['S'] }).group, 'no')
  assert.equal(evaluate({ ...listing, exposure: 'South East' }, pilot).group, 'match')
})

test('conflicting sources are kept for review, unverifiable plans do not overrule Exposure', () => {
  const filters = { directions: ['S'] }
  const listing = { ...richmond, exposure: 'South', planDirection: 'W' }
  const result = evaluate(listing, filters)
  assert.equal(result.group, 'review')
  assert.equal(result.checks[0].status, 'conflict')
  assert.match(result.checks[0].detail, /Exposure.*南.*Floor Plan.*西/)
  assert.equal(status({ ...listing, planMatched: false }, filters), 'yes')
  assert.equal(status({ ...listing, planHasNorth: false }, filters), 'yes')
  assert.equal(status({ exposure: 'S', remarks: 'West-facing living room' }, filters), 'conflict')
  assert.equal(status({ remarks: 'Bedroom faces south, north-facing balcony' }, filters), 'unknown')
  assert.equal(status({ remarks: '客厅朝南' }, filters), 'yes')
})

test('rear yard and condo evidence never transfer to each other', () => {
  const filters = { directions: ['E', 'W'] }
  assert.equal(status({ type: 'house', exposure: 'West', planDirection: 'West' }, filters), 'unknown')
  assert.equal(status({ type: 'house', rear: 'AI8' }, filters), 'yes')
  assert.equal(status({ type: 'house', rear: 'AI8', yardDirection: 'S' }, filters), 'conflict')
  assert.equal(status({ type: 'house', yardDirection: 'W' }, filters), 'yes')
  assert.equal(status({ type: 'house', remarks: 'East-facing backyard' }, filters), 'yes')
  assert.equal(status({ type: 'condo', rear: 'W', features: 'AI8' }, filters), 'unknown')
  assert.equal(status({ type: 'condo', features: 'BB1' }, filters), 'yes')
  assert.equal(status({ type: 'condo', mode: 'rent', features: 'BB1' }, filters), 'unknown')
})

test('unit cooling requires positive text or an explicit verified field', () => {
  const filters = { ac: true }
  for (const remarks of [
    'Heat pump',
    'Geothermal',
    'Air conditioning in lobby only',
    'In-suite AC permitted',
    'Unit has a rough-in for future A/C',
    'A/C in common areas',
    '允许加装空调',
  ]) {
    assert.equal(status({ remarks }, filters), 'unknown', remarks)
  }
  const both = evaluate({ features: 'AX1, AY1, AQ5' }, filters)
  assert.equal(both.group, 'review')
  assert.match(both.checks[0].detail, /AX1.*AY1/)
  assert.equal(status({ remarks: 'The suite has central A/C.' }, filters), 'yes')
  assert.equal(status({ remarks: '户内有空调。' }, filters), 'yes')
  assert.equal(status({ remarks: 'No in-suite air conditioning' }, filters), 'no')
  assert.equal(status({ remarks: 'No A/C', ac: true }, filters), 'conflict')
  assert.equal(status({ ac: false }, filters), 'no')
})

test('one group per listing, including optional, missing and overridden checks', () => {
  assert.equal(evaluate(richmond, pilot).group, 'unknown')
  assert.equal(evaluate({ ...richmond, beds: 1 }, pilot, { beds: 'yes' }).group, 'no')
  assert.equal(
    evaluate({ ...richmond, ac: false, exposure: 'S' }, { ...pilot, preferences: ['ac'] }).group,
    'match',
  )
  assert.equal(
    evaluate({ ...richmond, price: undefined, ac: true, exposure: 'S' }, pilot).group,
    'review',
  )
  const manual = evaluate(richmond, pilot, { directions: 'yes', ac: 'yes' })
  assert.equal(manual.group, 'match')
  assert.match(manual.checks.at(-1).source, /Realtor/)
  assert.equal(evaluate(richmond, pilot, { ac: 'no' }).group, 'no')
  assert.equal(evaluate(richmond, pilot, { ac: 'yes' }).group, 'review')
  assert.equal(evaluate(richmond, pilot).group, 'unknown')
})

test('only verified address and zoning fields can satisfy matching hints', () => {
  const filters = { school: 'Semiahmoo Secondary', zone: 'R1' }
  const map = { schoolHint: 'Semiahmoo Secondary', zoneHint: 'R1' }
  assert.equal(evaluate(map, filters).group, 'review')
  const verified = { ...map, school: 'Semiahmoo Secondary School', schoolYear: '2026–27', zone: 'R-1' }
  assert.equal(evaluate(verified, filters).group, 'match')
  assert.equal(evaluate({ ...verified, school: 'Semiahmoo Elementary' }, filters).group, 'no')
  assert.equal(evaluate({ ...verified, zone: 'R10' }, filters).group, 'no')
})

test('assessment uses current price and same-year total, including the exact unrounded threshold', () => {
  const filters = { discount: 15, assessmentYear: 2026 }
  const listing = { price: 850_000, assessed: 1_000_000, assessmentYear: '2026' }
  assert.equal(assessGap(listing), 15)
  assert.equal(status(listing, filters), 'yes')
  assert.equal(status({ ...listing, price: 850_000.01 }, filters), 'no')
  assert.equal(assessGap({ ...listing, price: 1_020_000 }), -2)
  for (const issue of [
    { assessed: 0 },
    { price: undefined },
    { assessmentYear: 2025 },
    { assessmentYear: '' },
    { mode: 'rent' },
    { multiParcel: true },
    { assessmentMatched: false },
  ]) {
    assert.equal(assessGap({ ...listing, ...issue }, 2026), null)
    assert.equal(status({ ...listing, ...issue }, filters), 'unknown')
  }
})

test('ocean views, foreclosure, dock and development need more than generic marketing clues', () => {
  const filters = { ocean: true, foreclosure: true, dock: true, development: true }
  const leads = {
    view: 'BI8 Water',
    features: 'AB4 AO12',
    zone: 'R1',
    remarks:
      'Court ordered sale. Shared dock nearby. Redevelopment potential. Partial ocean view from the public rooftop.',
  }
  assert.equal(evaluate(leads, filters).group, 'review')
  assert.equal(status({ remarks: 'Ocean view from the living room.' }, { ocean: true }), 'yes')
  const verified = evaluate({ ...leads, ...filters }, filters)
  assert.equal(verified.group, 'match')
  assert.match(verified.checks.at(-1).detail, /审批/)
  for (const key of Object.keys(filters))
    assert.equal(evaluate({ ...leads, [key]: false }, filters).group, 'no')
})

test('demo prompts are reproducible in chat from a clean sale search', async () => {
  const { scenarios, demo } = await import('../src/demo.js')
  for (const [title, prompt, filters] of scenarios) {
    const parsed = parseChat(prompt, { ...emptyFilters(), mode: 'sale' })
    assert.deepEqual(parsed, { ...emptyFilters(), ...filters }, title)
    assert.ok(
      demo.some((listing) => evaluate(listing, parsed).group === 'match'),
      title,
    )
  }
  assert.deepEqual(parseChat('加上南素里', pilot), { ...pilot, cities: ['Richmond', 'South Surrey'] })
  assert.equal(parseChat('低于评估价15%').discount, 15)
  assert.equal(parseChat('R1').zone, 'R1')
})

test('negated follow-ups clear filters, including grouped requests and assessment year', () => {
  for (const prompt of ["I don't want air conditioning", '无空调', '不需要冷气']) {
    assert.deepEqual(parseChat(prompt, pilot), { ...pilot, ac: false }, prompt)
  }
  assert.equal(parseChat('海景不要了', { ...pilot, ocean: true }).ocean, false)
  assert.deepEqual(parseChat('不要空调和海景', { ...pilot, ocean: true }), { ...pilot, ac: false })
  assert.deepEqual(parseChat('取消评估价限制', { ...pilot, discount: 15, assessmentYear: 2026 }), pilot)
  assert.equal(parseChat('Rental condo in Richmond with monthly rent below 3500').maxPrice, 3500)
  assert.equal(parseChat('租3500以内').mode, 'rent')
})

test('ambiguous direction values and equipment wording stay unresolved', () => {
  for (const exposure of ['N/A', 'No south', 'Unknown', '未知']) {
    assert.equal(status({ exposure }, { directions: ['N', 'S'] }), 'unknown', exposure)
  }
  for (const remarks of [
    'In-suite laundry and building A/C',
    'This home has pre-wired A/C',
    'In-unit AC prohibited by strata',
    'This suite features heat pump for heating, cooling to be confirmed',
  ]) {
    assert.equal(status({ remarks }, { ac: true }), 'unknown', remarks)
  }
  for (const remarks of [
    'A/C in the suite',
    'Apartment is air conditioned',
    'Air conditioning throughout this unit',
  ]) {
    assert.equal(status({ remarks }, { ac: true }), 'yes', remarks)
  }
})
