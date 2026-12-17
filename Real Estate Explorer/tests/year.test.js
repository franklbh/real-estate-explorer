import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_YEAR, MIN_YEAR, parseYear, validYear } from '../src/year.js'

function expectYear(text, minYear, maxYear) {
  const { patch, warnings, rest } = parseYear(text)
  assert.deepEqual(warnings, [], text)
  assert.deepEqual(patch, { minYear, maxYear }, text)
  return rest
}

test('listing years require four digits and allow planned completions', () => {
  for (const value of [MIN_YEAR, 1990, new Date().getFullYear() + 1, MAX_YEAR])
    assert.equal(validYear(value), value)
  for (const value of [' 1990 ', '１９９０', '一九九零', '一九九〇'])
    assert.equal(validYear(value), 1990)
  for (const value of [
    null,
    undefined,
    '',
    0,
    MIN_YEAR - 1,
    MAX_YEAR + 1,
    2020.5,
    '03',
    '2010年',
    '2e3',
    '2010-11',
    'unknown',
    [1990],
  ])
    assert.equal(validYear(value), 0, String(value))
})

test('White Rock request consumes only the construction dates', () => {
  const text =
    '帮我找一套在白石的独立屋，预算是两百五十万以内，要求 semiahmoo 学区，房子必须是在一九九零年到二零一零年之间建成的。'
  const rest = expectYear(text, 1990, 2010)
  assert.match(rest, /白石的独立屋，预算是两百五十万以内，要求 semiahmoo 学区/)
  assert.doesNotMatch(rest, /一九九|二零一|建成/)
})

test('year ranges include both endpoints and accept Chinese digits and follow-ups', () => {
  for (const text of [
    '1990-2010',
    '一九九〇/二〇一〇',
    '１９９０～２０１０ 年建成',
    '房子的建造年份是1990年至2010年',
    '年份改成一九九〇年到二〇一〇年',
    '建造年份介于 1990 和 2010 之间',
    '在1990年和2010年之间建成',
    '建于1990年到二〇一〇年间',
    'a house that was built between 1990 and 2010',
    'Built from 1990 through 2010',
    'year built: 1990–2010',
    'White Rock detached 1990 to 2010',
  ])
    assert.doesNotMatch(expectYear(text, 1990, 2010), /1990|2010|一九九|二〇一/)
  expectYear('built in 1990', 1990, 1990)
  expectYear('一九九〇年建成', 1990, 1990)
  expectYear('年份改成 2001', 2001, 2001)
  expectYear('建造年份改成 2001 至 2001', 2001, 2001)
})

test('strict and inclusive bounds, including paired comparisons', () => {
  for (const text of ['built after 2000', '2000年之后建的', '2000年以后', '建造年份晚于2000'])
    expectYear(text, 2001, 0)
  for (const text of ['built before 2000', '二〇〇〇年以前建成', '2000年前', '建造年份早于2000'])
    expectYear(text, 0, 1999)
  for (const text of [
    'built since 2000',
    'built in 2000 or newer',
    '年份不早于2000',
    '建造时间不要早于2000年',
    'built not before 2000',
    '2000年及以后建成',
  ])
    expectYear(text, 2000, 0)
  for (const text of ['built on or before 2000', '年份不晚于2000', '2000年及以前建成'])
    expectYear(text, 0, 2000)
  expectYear('built after 1990 and before 2010', 1991, 2009)
  expectYear('1990年以后2010年以前建成', 1991, 2009)
})

test('clear year explicitly resets both bounds and leaves unrelated changes intact', () => {
  for (const text of [
    '建造年份不限',
    '年份不限制',
    '年份改成不限',
    '去掉建成年份',
    '取消年份限制',
    'remove year built',
    'clear the construction year',
  ])
    expectYear(text, 0, 0)
  assert.match(expectYear('去掉年份，预算改成200万', 0, 0), /预算改成200万/)
})

test('unrelated dates, area, assessments and rental amounts stay intact', () => {
  for (const text of [
    '年份不变',
    '评估年份不限',
    '取消评估年份限制',
    '低于 2025 年 BC 评估价 15%',
    '15% below 2025 BC Assessment',
    '评估年份改成2025年',
    'BC Assessment 年份 2025',
    '评估价年份改成2025年',
    '2025 年入学',
    '2025-2026 学年',
    '2025年到2026年的学区',
    'school year 2025/2026',
    '2025–2026 school year',
    '2000-2010 sqft',
    '1990–2010 ft²',
    '1990-2010 m²',
    '1990-2010 square meters',
    '面积1990到2010平方英尺',
    '1990 square feet',
    '2000呎',
    'rent $1990',
    '月租 2000 以内',
    '租金1990-2010',
    '租房2000-2010',
    'rent between 1990 and 2010',
    '1990-2010 per month',
    '翻新年份是2020年',
    '2025年装修',
    '翻新于2020年',
    '2010年以后翻新',
    '1990年到2010年之间翻新的',
    'renovated between 1990 and 2010',
    'renovated after 2001',
  ])
    assert.deepEqual(parseYear(text), { patch: {}, rest: text, warnings: [] }, text)
})

test('the next parser sees rental amounts and assessment years but never a consumed year', () => {
  const rent = expectYear('Rent a condo built in 1999 for $2010', 1999, 1999)
  assert.match(rent, /Rent a condo.*\$2010/)
  assert.doesNotMatch(rent, /1999/)
  assert.match(expectYear('rent for $1990 built in 2001', 2001, 2001), /\$1990/)
  assert.match(expectYear('月租1990建造年份2010', 2010, 2010), /月租1990/)
  assert.match(expectYear('租金2000建于1999年', 1999, 1999), /租金2000/)
  const assessed = expectYear('1995年建成，2020年翻新，低于2025年评估价15%', 1995, 1995)
  assert.match(assessed, /2020年翻新，低于2025年评估价15%/)
  assert.doesNotMatch(assessed, /1995/)
})

test('invalid and ambiguous construction dates warn without overwriting prior years or prices', () => {
  for (const text of [
    '建造年份2010到1990',
    'built between 1990 and 3000',
    '建于9999年',
    '建造年份2010-',
    'built between 1990',
    'built in 1990 or 2000',
    '建于2000年或2005年',
    'built in 2011, built in 2014',
    '1990年以前2000年以后建造',
    'built before 1800',
  ]) {
    const { patch, warnings, rest } = parseYear(text)
    assert.deepEqual(patch, {}, text)
    assert.ok(warnings.length, text)
    assert.doesNotMatch(rest, /\d{4}/, text)
  }
})

test('both sides of an inclusive year comparison survive repeated qualifiers', () => {
  expectYear('built no earlier than 1990 and no later than 2010', 1990, 2010)
  expectYear('建造年份不晚于2010年且不早于1990年', 1990, 2010)
  expectYear('建于2000年或之后', 2000, 0)
  expectYear('建造年份必须大于2000年', 2001, 0)
})
