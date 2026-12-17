// Include planned completions. A missing or malformed year is unknown.
export const MIN_YEAR = 1800
export const MAX_YEAR = new Date().getFullYear() + 10
const digits = '零一二三四五六七八九'

export function validYear(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return 0
  const text = String(value)
    .trim()
    .normalize('NFKC')
    .replace(/[〇零一二三四五六七八九]/g, (c) => (c === '〇' ? 0 : digits.indexOf(c)))
  const year = Number(text)
  return /^\d{4}$/.test(text) && year >= MIN_YEAR && year <= MAX_YEAR ? year : 0
}

const field = String.raw`(?:(?:建造|建成|建筑|建房|竣工|落成|完工|兴建)(?:年(?:份|代)?|时间|日期)?|建[于於]|(?<!(?:评估价?|估值|装修|翻新|入学|学区|税务|assessment)的?\s*)年份|\b(?:year built|built|constructed|construction year|year of construction)\b)`
const clear = new RegExp(
  String.raw`(?:取消|去掉|删除|移除|不限制?|不要求|不需要|\b(?:clear|remove|drop|ignore) (?:the )?)\s*${field}\s*(上限|下限)?|${field}\s*(上限|下限)?\s*(?:改成|改为)?\s*(?:不(?:限制?|要求|需要)|无所谓|都行|doesn['’]t matter)`,
  'gi',
)
const prefix = new RegExp(
  String.raw`(?:(${field})\s*(上限|下限)?\s*(?:改成|改为|换成|必须|要求|is|:|：|=|是|为)?\s*)?(不[要能得可应]?(?:早于|晚于|低于|高于|小于|大于)|早于|晚于|大于|小于|至少|至多|介于|在|从|于|\b(?:between|from|in|since|before|after|by|no earlier than|no later than|not before|not after|on or after|on or before)|>=?|<=?|≥|≤)?\s*$`,
  'i',
)
const suffix =
  /^\s*(?:之间|间)?\s*([及或]?[以之]?[前后]|以来|起|\+|or (?:newer|later|older|earlier))?\s*(建(?!筑|[造成]?[于於年])(?:造|成|好)?|盖(?:的|好|成)|竣工|落成|完工|兴建|built\b(?!\s*(?:in|between|from|since|after|before|\d)))?/i
const number =
  /(?<![\d０-９零〇一二三四五六七八九])[\d０-９零〇一二三四五六七八九]{2,6}(?![\d０-９零〇一二三四五六七八九])(?:\s*年)?/g
const otherBefore =
  /(?:[$￥]|租[房金]?|预算|价格|面积|评估价?|估值|翻新|装修|学年|学区|入学|\b(?:rent|budget|price|assessment|renovated|school year|sq\.? ?ft))\s*(?:年份?)?\s*(?:改成|是|为|在|[:：]|in|of|between|from|since|before|after)?\s*$/i
const otherAfter =
  /^\s*(?:[以之]?[前后]|之间|间)?的?\s*(?:平|尺|呎|元|万|加元|\/月|学年|学区|(?:bc\s*)?(?:评估|估值|assessment)|装修|翻新|入学|school year|renovat|sq\.?\s*(?:ft|feet)|square (?:feet|foot|metres?|meters?)|sf\b|ft[²2]|m[²2]|sqm\b|cad|per month|\/mo)/i

// Both ends of a range are inclusive. Strict comparisons become inclusive integer bounds.
function bounds(first, last, op) {
  if (last) return { minYear: first, maxYear: last }
  if (/^(?:after|晚于|大于|[以之]?后|>)$/i.test(op)) return { minYear: first + 1, maxYear: 0 }
  if (/^(?:before|早于|小于|[以之]?前|<)$/i.test(op)) return { minYear: 0, maxYear: first - 1 }
  if (
    /^(?:since|from|no earlier than|not before|on or after|or newer|or later|至少|不[要能得可应]?(?:早于|低于|小于)|[及或][以之]?后|以来|起|\+|>=|≥)$/i.test(
      op,
    )
  )
    return { minYear: first, maxYear: 0 }
  if (
    /^(?:by|no later than|not after|on or before|or older|or earlier|至多|不[要能得可应]?(?:晚于|高于|大于)|[及或][以之]?前|<=|≤)$/i.test(
      op,
    )
  )
    return { minYear: 0, maxYear: first }
  return { minYear: first, maxYear: first }
}

export function parseYear(text, { rent, previousRental } = {}) {
  let patch = {}
  const warnings = new Set()
  const source = text.replace(clear, (_, before, after) => {
    const limit = before || after
    if (limit !== '上限') patch.minYear = 0
    if (limit !== '下限') patch.maxYear = 0
    return ' '
  })
  const tokens = [...source.matchAll(number)]
  let rest = '',
    cursor = 0
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const before = source.slice(cursor, token.index)
    const [left, fieldName, limit, comparison] = before.match(prefix)
    const leading = before.slice(0, before.length - left.length).trim()
    const next = tokens[i + 1]
    const gap = next && source.slice(token.index + token[0].length, next.index).trim()
    const between =
      /^(?:between|介于)$/i.test(comparison) ||
      (next && /^\s*之间/.test(source.slice(next.index + next[0].length)))
    const either = /^(?:or|或|或者)$/i.test(gap)
    const range =
      /^(?:[-–—~～－/至到]|to|through)$/i.test(gap) ||
      (/^(?:and|和|与)$/i.test(gap) && between) ||
      either
    const end = range ? next : token
    const offset = end.index + end[0].length
    const after = source.slice(offset)
    const [right, modifier, verb] = after.match(suffix)
    const first = validYear(token[0].replace(/年$/, ''))
    const last = range && validYear(end[0].replace(/年$/, ''))
    // A year without a building cue can refer to an assessment, a renovation or a school year.
    if (!fieldName && !verb) {
      if (otherBefore.test(before) || otherAfter.test(after)) continue
      if (range) {
        if (!first || !last) continue
        // 1800–2000 might be rent. Keep it for the price parser when the
        // request explicitly says rent, and clarify a bare follow-up.
        if (!token[0].endsWith('年') && !end[0].endsWith('年')) {
          if (rent) continue
          if (previousRental) warnings.add('请注明这是月租范围还是建造年份。')
        }
      } else {
        const standalone =
          /^(?:after|before|since|no earlier than|no later than|not before|not after|on or after|on or before|不[要能得可应]?[早晚]于|早于|晚于)$/i.test(
            comparison,
          ) && /(?:^|[;,，。])\s*(?:and|且|和|并且)?$/i.test(leading)
        if (!standalone && !(token[0].endsWith('年') && modifier)) continue
      }
    }
    if (range) i++
    rest += source.slice(cursor, token.index - left.length) + ' '
    cursor = offset + right.length

    if (
      /(?:不要|排除|不考虑|别看|\b(?:exclude|not|avoid))\s*$/i.test(leading) ||
      /^\s*的?(?:不要|排除|不考虑)/.test(after.slice(right.length)) ||
      (limit && (range || comparison || modifier))
    ) {
      warnings.add('请直接指定需要保留的建造年份范围。')
      continue
    }
    if (!first || (range && !last)) {
      warnings.add(`请填写 ${MIN_YEAR} 至 ${MAX_YEAR} 之间的四位建造年份。`)
      continue
    }
    if (either || (range && (modifier || /^(?:after|before|since|早于|晚于)$/i.test(comparison)))) {
      warnings.add('请明确建造年份范围，例如 1990 至 2010 年。')
      continue
    }
    if (!range && (between || /^\s*(?:[-–—~～－至到]|to\b)/i.test(after))) {
      warnings.add('请补全建造年份范围。')
      continue
    }
    // A named limit edits just that side of the previous search.
    const value = limit
      ? { [limit === '下限' ? 'minYear' : 'maxYear']: first }
      : bounds(first, last, modifier || comparison)
    if (patch.minYear || patch.maxYear) {
      if ((value.minYear && patch.minYear) || (value.maxYear && patch.maxYear)) {
        warnings.add('有多个建造年份条件，请明确一个范围。')
        continue
      }
      value.minYear ||= patch.minYear
      value.maxYear ||= patch.maxYear
    }
    if (
      (value.minYear && value.maxYear && value.minYear > value.maxYear) ||
      value.minYear > MAX_YEAR ||
      (value.maxYear && value.maxYear < MIN_YEAR)
    )
      warnings.add('建造年份范围无效，请核对起止年份。')
    patch = value
  }
  return {
    patch: warnings.size ? {} : patch,
    rest: rest + source.slice(cursor),
    warnings: [...warnings],
  }
}
