// Compare the same property and assessment year. Display rounding never determines eligibility.
const cad = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 })
export const validAmount = (value) =>
  value > 0 && Number.isSafeInteger(Math.round(value * 100)) && Math.round(value * 100) / 100 === value
export const dollars = (value) => '$' + cad.format(value)
export const validAssessmentYear = (year) => /^(19|20)\d{2}$/.test(String(year ?? '').trim())

function assessmentIssue(r, year) {
  if (r.mode === 'rent') return '租金不能与物业评估总额比较。'
  if (r.assessmentMatched === false || r.multiParcel) return '请核实同一物业、Unit 和地块。'
  if (!validAmount(r.assessed)) return '缺少有效的评估总额。'
  if (!validAmount(r.price)) return '缺少有效的挂牌价。'
  if (!validAssessmentYear(r.assessmentYear)) return '缺少评估年份。'
  if (year && Number(year) !== Number(r.assessmentYear))
    return '评估年份不符，请核对 ' + year + ' 年数据。'
  return ''
}

// Use the decimal rate as entered. Even 100 - 74.9 in binary can shift an
// exact limit down by one cent. BigInt division floors once, at the very end.
function priceLimit(assessed, rate) {
  const [decimal, exponent = '0'] = String(rate).split('e-')
  const fraction = decimal.split('.')[1] || ''
  const scale = 10n ** BigInt(2 + fraction.length + Number(exponent))
  const numerator = BigInt(decimal.replace('.', ''))
  const cents = BigInt(Math.round(assessed * 100))
  return Number((cents * (scale - numerator)) / scale) / 100
}

export function assessment(r, year, threshold = 0) {
  const issue = assessmentIssue(r, year)
  if (issue) return { gap: null, issue, threshold }
  const amount = r.assessed - r.price
  const gap = (amount * 100) / r.assessed
  const result = { gap, amount, issue }
  if (threshold > 0 && threshold <= 100) {
    const limit = priceLimit(r.assessed, threshold)
    Object.assign(result, { threshold, limit, meets: r.price <= limit })
  }
  return result
}

export function gapText(a, digits = 2) {
  if (a.gap === null) return a.issue
  if (!a.amount) return '等于评估价'
  const percentage = Math.abs(a.gap).toFixed(digits)
  let display = Number(percentage) ? percentage : '< ' + 1 / 10 ** digits
  if (a.gap > 0 && a.threshold) {
    if (!a.meets && Number(percentage) >= a.threshold) display = '< ' + a.threshold
    if (a.meets && Number(percentage) < a.threshold) display = '≥ ' + a.threshold
  }
  return (a.gap > 0 ? '低于估值 ' : '高于估值 ') + display + '%'
}
export function assessmentDetail(a) {
  if (a.gap === null) return a.issue
  const summary = gapText(a) + ' · 相差 ' + dollars(Math.abs(a.amount))
  return a.threshold
    ? summary + '。至少低 ' + a.threshold + '% 时，挂牌价上限为 ' + dollars(a.limit) + '。'
    : summary
}
