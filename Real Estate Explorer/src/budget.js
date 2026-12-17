// Parse monetary amounts separately from dates, room counts, distances and percentages.
// The caller normalizes thousands separators, Chinese numbers and case first.
const units = { 万: 10000, 千: 1000, k: 1000, w: 10000, m: 1000000, million: 1000000 }
const token = /(\$|cad\s*\$?)?\s*(\d+(?:\.\d+)?)(?:\s*(万|千|million\b|[kmw]\b))?/gi
const priceCue =
  /预算|价格|租金|月租|挂牌价|房价|上限|下限|budget|price|rent|under|up to|at least|maximum|minimum|\b(?:max|min)\b|不超过|不低于/i
const unrelated =
  /^\s*(?:年|学年|卧|房|室|卫|浴|楼|层|尺|平|分钟|米|%|公里|ft|sq|bed|bath|km|met(?:er|re)|assessment)/i
const separator = /^\s*(?:到|至|[-~–—]|to|and)\s*$/i

function amounts(text, mode) {
  const values = []
  for (const m of text.matchAll(token)) {
    const [full, currency, digits, unit] = m
    const before = text.slice(0, m.index)
    const after = text.slice(m.index + full.length)
    const value = Number(digits)
    if (!currency && !unit && unrelated.test(after)) continue
    if (
      !currency &&
      unit === 'm' &&
      (value >= 100 || /距离|地铁|步行|车站|高速|away|within|distance/.test(text))
    )
      continue
    const explicit = currency || unit || /^\s*(?:加元|元|cad|per month|\/mo)/i.test(after)
    const context = priceCue.test(before) || /^\s*(?:以内|以下|以上|起)/.test(after)
    const plain = value >= 100000 || (value >= 100 && (context || mode === 'rent'))
    if (
      !explicit &&
      /评估|估值|assessment|assessed|学年|翻新|renovat/i.test(text) &&
      value >= 1900 &&
      value <= 2100
    )
      continue
    values.push({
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

export function parseBudget(text, mode) {
  const values = amounts(text, mode)
  const price = (x, unit = x.unit) => Math.round(x.value * (units[unit] || 1))
  for (let i = 1; i < values.length; i++) {
    const a = values[i - 1],
      b = values[i]
    if (!separator.test(text.slice(a.end, b.start))) continue
    if (!a.explicit && !b.explicit && !(a.plain && b.plain)) continue
    const minPrice = price(a, a.unit || (a.value < 10000 && b.unit))
    const maxPrice = price(b, b.unit || (b.value < 10000 && a.unit))
    return { minPrice, maxPrice }
  }
  const x = values.find((v) => v.explicit) || values.find((v) => v.plain)
  if (!x) return null
  const lower =
    /(?:至少|不低于|不少于|下限|最低|起价|at least|minimum|min|from|above|over|>=|≥)\s*(?:为|是|改成|调到|of)?\s*$/i.test(
      x.before,
    ) || /^\s*(?:以上|起|及以上|and up|\+)/.test(x.after)
  return lower ? { minPrice: price(x) } : { maxPrice: price(x) }
}
