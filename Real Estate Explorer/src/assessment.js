// Compare the same property and assessment year. Display rounding never determines eligibility.
const cad = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 })
// Prices and floor areas both accept positive values with at most two decimal places.
export function hundredths(value) {
  const scaled = Math.round(value * 100)
  return value > 0 && Number.isSafeInteger(scaled) && scaled / 100 === value ? scaled : null
}

export const validAmount = (value) => hundredths(value) !== null
export const dollars = (value) => '$' + cad.format(value)
export const validAssessmentYear = (year) => /^(19|20)\d{2}$/.test(String(year ?? '').trim())

export function assessmentModeIssue(mode) {
  if (mode === null) return '请先核实出售或出租。'
  if (mode === 'rent') return '租金不能与物业评估总额比较。'
  return ''
}

function assessmentIssue(r, year, total) {
  const issue = assessmentModeIssue(r.mode)
  if (issue) return issue
  if (r.assessmentMatched === false || r.multiParcel) return '请核实同一物业、Unit 和地块。'
  if (total === null) return '缺少有效的评估总额。'
  if (!validAssessmentYear(r.assessmentYear)) return '缺少评估年份。'
  if (year && Number(year) !== Number(r.assessmentYear))
    return '评估年份不符，请核对 ' + year + ' 年数据。'
  return ''
}

// Use the decimal rate as entered. Even 100 - 74.9 in binary can shift an
// exact limit down by one cent. BigInt division floors once, at the very end.
function priceLimit(totalCents, rate) {
  const [decimal, exponent = '0'] = String(rate).split('e-')
  const fraction = decimal.split('.')[1] || ''
  const scale = 10n ** BigInt(2 + fraction.length + Number(exponent))
  const numerator = BigInt(decimal.replace('.', ''))
  return Number((BigInt(totalCents) * (scale - numerator)) / scale)
}

export function assessment(r, year, threshold = 0) {
  const total = hundredths(r.assessed)
  const price = hundredths(r.price)
  const issue = assessmentIssue(r, year, total)
  if (issue) return { gap: null, issue, threshold }
  if (price === null) return { gap: null, issue: '缺少有效的挂牌价。', threshold, needsPrice: true }
  const difference = total - price
  const amount = difference / 100
  const gap = (difference * 100) / total
  const result = { gap, amount, issue }
  if (threshold > 0 && threshold <= 100) {
    const limit = priceLimit(total, threshold)
    Object.assign(result, { threshold, limit: limit / 100, meets: price <= limit })
  }
  return result
}

export function gapText(a, digits = 2) {
  if (a.gap === null) return a.issue
  if (!a.amount) return '等于评估价'
  const percentage = Math.abs(a.gap).toFixed(digits)
  const rounded = Number(percentage)
  let display = rounded ? percentage : '< ' + 1 / 10 ** digits
  // Without an active threshold, do not round a near miss up to a whole percentage.
  if (!a.threshold && a.gap > 0 && Number.isInteger(rounded) && rounded > a.gap) display = '< ' + rounded
  if (a.gap > 0 && a.threshold) {
    if (!a.meets && rounded >= a.threshold) display = '< ' + a.threshold
    if (a.meets && rounded < a.threshold) display = '≥ ' + a.threshold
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
