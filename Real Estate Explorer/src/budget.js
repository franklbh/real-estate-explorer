import { hundredths, validAmount } from './assessment.js'

// Parse a quantity with its unit before considering bare numbers as money. Dates
// have already been consumed by parseYear. Zero is the UI's "no limit" value.
export const amountStep = 0.01
const price = {
  step: amountStep,
  min: 'minPrice',
  max: 'maxPrice',
  label: '预算',
  namePattern: /预算|价格|租金|月租|挂牌价|房价|\b(?:budget|price|rent)\b/,
}
export const measurements = [
  {
    min: 'beds',
    max: 'maxBeds',
    label: '卧室',
    field: 'beds',
    step: 1,
    unit: ' 房',
    unitPattern:
      /个?卧(?:室)?|个?房(?:间)?(?!价|源|龄|型)|床|室(?!内)|beds?(?:rooms?)?\b|b[rd]\b|bdrms?\b/,
    namePattern: /卧室?(?:数量|数)?|房间数|房数|床数|\b(?:beds?|bedrooms?)\b/,
  },
  {
    min: 'baths',
    max: 'maxBaths',
    label: '卫浴',
    field: 'baths',
    step: 0.5,
    unit: ' 卫',
    unitPattern: /个?(?:卫(?:生间|浴)?|浴室?)|baths?(?:rooms?)?\b|ba\b/,
    namePattern: /卫(?:生间|浴)?(?:数量|数)?|浴室|\b(?:baths?|bathrooms?)\b/,
  },
  {
    min: 'minSqft',
    max: 'maxSqft',
    label: '室内面积',
    field: 'sqft',
    step: amountStep,
    unit: ' ft²',
    unitPattern: /(?:平方|平)?(?:英)?[尺呎]|sq\.?\s*(?:ft|feet)\b|square\s+(?:feet|foot)\b|sf\b|ft2\b/,
    namePattern: /(?:室内|居住|房屋|建筑)?面积|\b(?:sq\.?\s*ft|square footage|living area|size)\b/,
  },
]

const quantities = [price, ...measurements]
export function validateQuantities(filters) {
  for (const { min, max, step, label } of quantities) {
    const low = filters[min] ?? 0,
      high = filters[max] ?? 0
    if (step === amountStep) {
      if ([low, high].some((v) => v !== 0 && !validAmount(v)))
        return label + '请填写非负数，最多保留两位小数。'
    } else if (
      [low, high].some((v) => typeof v !== 'number' || v < 0 || !Number.isSafeInteger(v / step))
    )
      return label + (step === 1 ? '请填写非负整数。' : '请填写整数或半卫。')
    if (high && low > high) return label + '下限不能超过上限。'
  }
  return ''
}

const lower =
  /至少|不少于|不低于|不小于|大于或?等于|下限|最低|最少|起价|\b(?:at least|minimum|min|from|above|over)\b|>=|≥/
const upper =
  /至多|不超(?:过)?|不高于|不多于|不大于|小于或?等于|上限|最高|最多|\b(?:at most|up to|maximum|max|under|below)\b|<=|≤/
const exact = /恰好|正好|刚好|只要|只看|\b(?:exactly|only)\b|(?<![<>])=/
const strictLower = /大于|高于|多于|超过|>(?!=)|\bmore than\b/
const strictUpper = /小于|低于|少于|<(?!=)|\b(?:less|fewer) than\b/
const compare =
  '(?:' +
  [lower, upper, exact, strictLower, strictUpper].map((p) => p.source).join('|') +
  String.raw`)\s*(?:为|是|改成|改为|改到|调到|of|:)?\s*`
const comparison = new RegExp(compare + '$')
const suffix =
  /\s*(以上|及以上|起|以内|以下|及以下|or more|and up|or less|or fewer|maximum|max\b|minimum|min\b|only\b|\+)/
const priceSuffix = new RegExp('^' + suffix.source)
const above = /以上|起|or more|and up|min|\+/
const clear =
  /取消|清除|去掉|移除|删除|不限(?:制)?|不要限制|不要求|不需要|无所谓|\b(?:remove|clear|drop|ignore|any|no limit on)\b/
const number = /(?:\d+(?:\.\d+)?|\.\d+)/.source
for (const spec of quantities) {
  const field =
    '(?:' + spec.namePattern.source + String.raw`)\s*(?:的?\s*(?:上限|下限|限制|limit|maximum|minimum))?`
  const numbered = spec.unitPattern
    ? String.raw`|${number}\s*(?:${spec.unitPattern.source})\s*(?:限制|要求)`
    : ''
  spec.clear = new RegExp(
    String.raw`(?:${clear.source})\s*(?:the )?(?:${field}${numbered})|${field}\s*(?:改成|改为)?\s*(?:不限(?:制)?|无所谓|不要求|不需要|取消|doesn['’]t matter)`,
    'g',
  )
  if (!spec.unitPattern) continue
  spec.missingUnit = new RegExp(String.raw`${field}\s*(?:约|改成|改为|[:=])?\s*(?:${compare})?\d`)
  const unit = String.raw`\s*\+?\s*-?\s*(?:` + spec.unitPattern.source + ')'
  const first = String.raw`(${number})(?:${unit})?\s*`
  spec.measure = new RegExp(
    String.raw`(?<![\d.$])(${compare})?(?:(?:between|介于)\s*${first}(?:and|和)\s*|${first}(?:到|至|[-–—~]|to|through)\s*)?(${number})${unit}(?:${suffix.source})?`,
    'g',
  )
}

// Shift decimal digits once. Multiplying a binary float (e.g. 1.025M) can yield a fractional dollar.
const powers = { 万: 4, 千: 3, k: 3, w: 4, m: 6, million: 6 }
function dollars(token, other) {
  const unit = token.unit || (token.value < 10000 && other?.unit)
  return Number(token.digits + 'e' + (powers[unit] || 0))
}
const amount =
  /(?<![\d.])(?:(\$|cad\s*\$?)\s*)?(\d+(?:\.\d+)?)(?:\s*(万|千|million\b|[kmw]\b))?(?:\s*(加元|元|cad\b|per month|\/mo))?/g
const unrelated =
  /^\s*(?:年|学年|卧|房|室|卫|浴|楼|层|尺|平|分钟|米|%|公里|ft|sq|bed|bath|km|met(?:er|re)|assessment)/
const gap = /^\s*(?:到|至|[-~–—]|to|and)\s*$/

function priceTokens(text, mode) {
  const values = []
  for (const m of text.matchAll(amount)) {
    const [full, currency, digits, unit, tail] = m
    const before = text.slice(0, m.index)
    const after = text.slice(m.index + full.length)
    const value = Number(digits)
    const explicit = currency || tail || unit
    if (!explicit && (unrelated.test(after) || /[a-z]-?$/.test(before))) continue
    if (!currency && unit === 'm' && (value >= 100 || /距离|步行|附近|away|within|distance/.test(text)))
      continue
    if (
      !explicit &&
      /评估|估值|估价|assessment|assessed|学年|翻新|renovat/.test(text) &&
      value >= 1900 &&
      value <= 2100
    )
      continue
    const cue =
      price.namePattern.test(before.split(/[,;。!?\n]/).at(-1)) ||
      comparison.test(before) ||
      priceSuffix.test(after)
    const plain = value >= 100000 || (value >= 100 && (cue || mode === 'rent'))
    values.push({
      digits,
      value,
      unit,
      before,
      after,
      explicit,
      plain,
      end: m.index + full.length,
      start: m.index,
    })
  }
  return values
}

export function parseQuantities(text, current) {
  const patch = {}
  const warnings = new Set()
  const release = new Set()
  function put(spec, key, value) {
    if (patch[key] !== undefined && patch[key] !== value) warnings.add('请明确' + spec.label + '范围。')
    patch[key] = value
  }
  function apply(spec, before, prefix, tail, value, end, plus = false) {
    const { min, max, step, label } = spec
    if (/(?:或者?|(?<![a-z])or)\s*$/.test(before))
      warnings.add('请用上下限指定' + label + '，不支持二选一。')
    if (/(?:取消|移除|去掉|不要|排除|不考虑|不是|不想要|without|exclude|not|no|-)\s*$/.test(before))
      warnings.add('请用上下限指定' + label + '。')
    if (value <= 0 || end <= 0) warnings.add(label + '须大于零，取消限制请写「' + label + '不限」。')
    if (end !== undefined || exact.test(prefix) || tail === 'only') {
      put(spec, min, value)
      put(spec, max, end ?? value)
      return
    }
    // An inclusive phrase can contain a strict operator (不低于, 大于等于).
    const atLeast = lower.test(prefix),
      atMost = upper.test(prefix)
    const strictLow = !atLeast && !atMost && strictLower.test(prefix)
    const strictHigh = !atLeast && !atMost && strictUpper.test(prefix)
    const low = atLeast || plus || above.test(tail) || strictLow
    const high = atMost || (tail && !above.test(tail)) || strictHigh
    if (low && high) warnings.add('请明确' + label + '上下限。')
    const key = high || (!low && spec === price) ? max : min
    const shift = strictLow ? 1 : strictHigh ? -1 : 0
    // Shift one representable unit without accidentally dropping fractional listings.
    const scaled = shift && step === amountStep ? hundredths(value) : null
    const bound = scaled === null ? value + shift * step : (scaled + shift) / 100
    if (bound <= 0) warnings.add(label + '须大于零。')
    // Changing a previous exact value to a single-sided request releases its other side.
    const other = key === min ? max : min
    if (current[min] && current[min] === current[max] && !/上限|下限/.test(prefix)) release.add(other)
    put(spec, key, bound)
  }
  for (const spec of quantities) {
    text = text.replace(spec.clear, (match) => {
      if (!/上限|maximum/.test(match)) put(spec, spec.min, 0)
      if (!/下限|minimum/.test(match)) put(spec, spec.max, 0)
      return ' '
    })
    if (!spec.measure) continue
    text = text.replace(spec.measure, (full, prefix, between, from, b, tail, index, source) => {
      const a = from || between
      apply(
        spec,
        source.slice(0, index),
        prefix,
        tail,
        Number(a || b),
        a ? Number(b) : undefined,
        full.includes('+'),
      )
      return ' '
    })
    if (spec.missingUnit.test(text))
      warnings.add(
        spec.field === 'sqft' ? '请注明室内面积单位，例如 900 平方英尺。' : '请在数字后注明房或卫。',
      )
  }
  const values = priceTokens(text, current.mode)
  let rest = '',
    cursor = 0
  for (let i = 0; i < values.length; i++) {
    const a = values[i],
      b = values[i + 1]
    const range =
      b &&
      (gap.test(text.slice(a.end, b.start)) ||
        (/介于\s*$/.test(a.before) && /^[和与]$/.test(text.slice(a.end, b.start).trim()))) &&
      (a.explicit || b.explicit || (a.plain && b.plain))
    if (!range && !a.explicit && !a.plain) continue
    if (!a.explicit && !(range && b.explicit) && current.mode !== 'rent' && a.value < 10000)
      warnings.add('请注明价格单位，例如 100 万，或月租 3500。')
    const prefix = a.before.match(comparison)?.[0] || ''
    const suffixMatch = (range ? b : a).after.match(priceSuffix)
    const tail = suffixMatch?.[1]
    if (range) {
      apply(price, a.before, prefix, tail, dollars(a, b), dollars(b, a))
      i++
    } else {
      if (/^\s*(?:到|至|[-–—~]|to\b)/.test(a.after)) warnings.add('请补全预算范围。')
      apply(price, a.before, prefix, tail, dollars(a))
    }
    rest += text.slice(cursor, a.start - prefix.length) + ' '
    cursor = (range ? b : a).end + (suffixMatch?.[0].length || 0)
  }
  for (const key of release) patch[key] ??= 0
  return { patch, rest: rest + text.slice(cursor), warnings: [...warnings] }
}
