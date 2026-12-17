import { parseBudget } from './budget.js'
import { parseYear, validYear } from './year.js'

// Pure local rules. A missing field, a clue and a verified negative mean different things.
export function emptyFilters() {
  return {
    cities: [],
    type: '',
    mode: '',
    minPrice: 0,
    maxPrice: 0,
    minYear: 0,
    maxYear: 0,
    beds: 0,
    baths: 0,
    directions: [],
    school: '',
    ac: false,
    discount: 0,
    assessmentYear: 0,
    ocean: false,
    foreclosure: false,
    dock: false,
    zone: '',
    development: false,
    preferences: [],
  }
}

const unique = (items) => [...new Set(items)]
const clean = (value) => String(value ?? '').trim()
const normalize = (value) => clean(value).normalize('NFKC').toLowerCase()
const keyOf = (value) => normalize(value).replace(/[\s.-]/g, '')
const knownValue = (value) =>
  /^(?:[-—?]+|n\/?a|null|unknown|unconfirmed|tbc|tbd|未提供|未知|待核实|待确认)$/i.test(clean(value))
    ? ''
    : clean(value)
const positive = (value) => Number.isFinite(value) && value > 0
const verdict = (condition) => (condition ? 'yes' : 'no')
const money = (value) => '$' + value.toLocaleString('en-CA', { maximumFractionDigits: 2 })

const cities = {
  'South Surrey': ['南素里', '南素理'],
  'White Rock': ['白石市', '白石镇', '白石'],
  'North Vancouver': ['北温哥华', '北温', 'north van'],
  'West Vancouver': ['西温哥华', '西温', 'west van'],
  'Vancouver West': ['温哥华西区', '温西'],
  'Vancouver East': ['温哥华东区', '温东', 'east vancouver'],
  'Port Coquitlam': ['高贵林港', 'poco'],
  'Port Moody': ['满地宝', '穆迪港'],
  'New Westminster': ['新西敏市', '新西敏', 'new west'],
  'Maple Ridge': ['枫树岭'],
  'Pitt Meadows': ['匹特草原'],
  Richmond: ['列治文', '烈治文', '里士满', 'VRI'],
  Vancouver: ['温哥华'],
  Burnaby: ['本拿比', '本那比'],
  Coquitlam: ['高贵林'],
  Surrey: ['素里', '素理'],
  Langley: ['兰里', '兰利'],
  Delta: ['三角洲'],
  Tsawwassen: ['措瓦森', 'tssawassen'],
  Ladner: ['拉德纳'],
  Abbotsford: ['阿伯茨福德'],
  Squamish: ['斯阔米什'],
  Whistler: ['惠斯勒'],
}
const cityNames = new Map(
  Object.entries(cities).flatMap(([name, aliases]) =>
    [name, ...aliases].map((alias) => [normalize(alias), name]),
  ),
)
const cityPattern = new RegExp(
  [...cityNames.keys()]
    .sort((a, b) => b.length - a.length)
    .map((alias) => (/^[a-z]/.test(alias) ? '(?<![a-z])' + alias + '(?![a-z])' : alias))
    .join('|'),
  'gi',
)

const directions = { N: '北', NE: '东北', E: '东', SE: '东南', S: '南', SW: '西南', W: '西', NW: '西北' }
const cardinal = { north: 'N', south: 'S', east: 'E', west: 'W' }
const codes = ['', 'E', 'N', 'NE', 'NW', 'S', 'SE', 'SW', 'W']
const directionPattern =
  /\b(?:(?:south|north)[ -]?(?:east|west)|north|east|south|west|[ns][ew]|[nsew])\b|[东西][南北]|[东南西北]/gi

// Retain question marks so an agent's question never turns into a positive assertion.
const sentences = (text) => clean(text).split(/[。；;\n]|[.!](?=\s|$)|(?<=[?？])/)
const tentative =
  /[?？]|\b(?:maybe|may|might|could|possible|possibly|potential|unknown|unconfirmed|unverified|verify|confirm|pending|tbc|tbd)\b|to be (?:confirmed|verified)|待核实|待确认|可能|未知|不确定/i

function parseDirections(text, codePrefix) {
  let value = normalize(text)
    .replace(/東/g, '东')
    .replace(/\bn\s*\/\s*a\b/g, '')
  if (codePrefix) {
    value = value.replace(/\b(bb|ai)\s*([1-8])\b/g, (_, prefix, index) =>
      prefix === codePrefix ? ' ' + codes[index] + ' ' : ' ',
    )
  }
  return unique(
    (value.match(directionPattern) || [])
      .map((token) => {
        if (/^[a-z]/i.test(token))
          return token
            .replace(/north|south|east|west/g, (word) => cardinal[word])
            .replace(/[ -]/g, '')
            .toUpperCase()
        return Object.keys(directions).find((code) => directions[code] === token)
      })
      .filter(Boolean),
  )
}

function checkDirection(listing, allowed) {
  const yard = listing.type === 'house'
  const label = yard ? '后院朝向' : '客厅朝向'
  const evidence = []
  function add(source, values) {
    if (values.length) evidence.push({ source, values })
  }
  const prefix = yard ? 'ai' : 'bb'
  const known = (value) =>
    tentative.test(value) || /\b(?:no|not|without)\b|不是|不朝|非/i.test(value) ? '' : value
  const field = known(yard ? listing.rear : listing.exposure)
  const tagPattern = new RegExp('\\b' + prefix + '[1-8]\\b(?!\\s*[:=]\\s*(?:0|false|n)\\b)', 'gi')
  const tags =
    listing.mode === 'rent'
      ? []
      : clean(listing.features)
          .split(/[,，;；·|\n]/)
          .flatMap((part) => known(part).match(tagPattern) || [])
  add(yard ? 'Rear Yard' : 'Exposure', parseDirections([field, ...tags].join(' '), prefix))
  if (listing.planMatched !== false && listing.planHasNorth !== false) {
    if (yard) add('地块图', parseDirections(known(listing.yardDirection)))
    else add('Floor Plan', parseDirections(known(listing.planDirection)))
  }
  const room = yard ? '(?:\\b(?:back ?yard|rear yard)\\b|后院)' : '(?:\\bliving (?:room|area)\\b|客厅)'
  const compass = '(?:' + directionPattern.source + ')'
  const aspects = compass + '(?:\\s*(?:and|&|/|和|及|、)\\s*' + compass + ')?'
  const direct = new RegExp(
    room +
      '\\s*((?:does |is )?(?:not )?(?:faces?|facing)|is(?: not)?|(?:并非|不是|不)?(?:朝向?|向))\\s*(' +
      aspects +
      ')(?!\\s+of\\b)|(' +
      aspects +
      ')[ -]?(?:facing|向)\\s*的?' +
      room,
    'gi',
  )
  const denied = []
  for (const sentence of sentences(listing.remarks)) {
    if (tentative.test(sentence)) continue
    const text = sentence.replace(/n['’]t\b/gi, ' not').replace(/東/g, '东')
    for (const match of text.matchAll(direct)) {
      const values = parseDirections(match[2] || match[3])
      const before = text.slice(0, match.index)
      if (
        /not|不|非/i.test(match[1]) ||
        /(?:\b(?:not|no|without)(?: a| an| the)?|不|非|没有)\s*$/i.test(before)
      )
        denied.push({ values, text: sentence.trim() })
      else add('Public Remarks', values)
    }
  }
  const denial = denied.length ? 'Public Remarks · ' + unique(denied.map((e) => e.text)).join('。') : ''
  if (!evidence.length)
    return {
      label,
      status: 'unknown',
      hasLead: !!denial,
      source: yard ? 'Rear Yard · Public Remarks' : 'Exposure · Public Remarks · Floor Plan',
      detail:
        (denial ? denial + '。' : '') +
        (yard
          ? '缺少后院方向，请核对地块、门牌与前后院。'
          : '请核对同一 Unit 的图纸、指北针和客厅窗户。'),
    }
  const common = evidence.reduce(
    (values, current) => values.filter((value) => current.values.includes(value)),
    evidence[0].values,
  )
  const conflict = !common.length || denied.some((e) => e.values.some((code) => common.includes(code)))
  const onlyExposure = evidence.length === 1 && evidence[0].source === 'Exposure'
  const matched = common.find((value) => allowed.includes(value))
  const detail = evidence
    .map((e) => {
      const values = matched ? [matched, ...e.values.filter((code) => code !== matched)] : e.values
      return e.source + ' · ' + values.map((code) => directions[code] + ' ' + code).join(' / ')
    })
    .join('，')
  return {
    label,
    source: unique([
      ...evidence.map((e) => e.source),
      ...(conflict && denial ? ['Public Remarks'] : []),
    ]).join(' · '),
    status: conflict ? 'conflict' : verdict(matched),
    detail:
      detail +
      (denial ? '，' + denial : '') +
      (conflict
        ? '。来源冲突，请核实。'
        : onlyExposure
          ? '。仅有 Exposure，客厅朝向未经交叉验证。'
          : ''),
  }
}

function assessmentIssue(listing, year) {
  if (!positive(listing.assessed) || !positive(listing.price)) return '缺少有效的挂牌价或评估总额。'
  if (listing.mode === 'rent') return '租金不能与物业评估总额比较。'
  if (listing.assessmentMatched === false || listing.multiParcel) return '请核实同一物业、Unit 和地块。'
  if (!/^(19|20)\d{2}$/.test(clean(listing.assessmentYear))) return '缺少评估年份。'
  if (year && Number(year) !== Number(listing.assessmentYear))
    return '评估年份不符，请核对 ' + year + ' 年数据。'
  return ''
}

export function assessGap(listing, year) {
  if (assessmentIssue(listing, year)) return null
  return ((listing.assessed - listing.price) * 100) / listing.assessed
}

function checkDiscount(listing, filters) {
  const gap = assessGap(listing, filters.assessmentYear)
  const amount = listing.assessed - listing.price
  return {
    label: '低于评估价 ≥ ' + filters.discount + '%',
    source: 'BC Assessment · List Price',
    status: gap === null ? 'unknown' : verdict(gap >= filters.discount),
    detail:
      gap === null
        ? assessmentIssue(listing, filters.assessmentYear)
        : listing.assessmentYear +
          ' 年评估总额 ' +
          money(listing.assessed) +
          '，挂牌 ' +
          money(listing.price) +
          '，' +
          (amount >= 0 ? '低 ' : '高 ') +
          money(Math.abs(amount)) +
          '（约 ' +
          Math.abs(gap).toFixed(2) +
          '%）。评估价不代表当前市价。',
  }
}

// AX1, AY1 and equipment names are leads. Only explicit in-unit evidence establishes cooling.
function coolingClaim(text) {
  const equipment = text.match(
    /\ba\s*\/?\s*c\b|air[- ]?condition(?:ing|ed|ers?)|\bcooling\b|空调|冷气|制冷/i,
  )
  if (!equipment) return
  if (/lobby|amenit|clubhouse|common (?:area|room)|hallway|大堂|公共|会所/i.test(text)) return
  const before = text.slice(0, equipment.index).trim()
  const after = text.slice(equipment.index + equipment[0].length).trim()
  if (
    /^(?:restrictions?|fees?|surcharges?|rules?|permitted|allowed|required|needed|限制|费用)/i.test(
      after,
    )
  )
    return
  if (
    /\b(?:no|without|lacks?|does not have|doesn['’]t have|is not|isn['’]t)(?: in[- ](?:suite|unit))?$|(?:无|没有|不含|不带|未|不能|无法)(?:配备|配有|安装|装|提供)?$/i.test(
      before,
    ) ||
    /^(?:(?:is |was )?not (?:yet )?(?:installed|included|provided)|未安装|未配备|[:：=]\s*(?:no|none|false|无|没有)$)/i.test(
      after,
    )
  )
    return 'no'
  if (
    /\b(?:no|without)\b|无|未|不|没有/i.test(before.split(/[,，]/).at(-1)) ||
    /\b(?:not|allowed|ready|optional|available|rough|future|pre[- ]?wired|portable|add|can|permit(?:ted)?|upgrade|prohibited|removed|broken|disabled|planned)\b|n['’]t\b|provision|hook[- ]?up|预留|加装|允许|(?:可|可以|能|计划)(?:安装|装)|不支持|未装|未安装|不能|无法|可选|已拆除/i.test(
      text,
    )
  )
    return
  if (
    /\b(?:in[- ](?:unit|suite|home)|(?:unit|suite|home|condo|apartment) (?:is|has|features|includes|offers|comes with|with)(?: an?)?)(?: (?:central|individual|installed|ductless|new|built-in))?$/i.test(
      before,
    )
  )
    return 'yes'
  if (
    /^(?:(?:is )?installed )?(?:in[- ]|throughout )(?:this |the |your )?(?:unit|home|suite|condo|apartment)\b/i.test(
      after,
    )
  )
    return 'yes'
  if (
    /air[- ]conditioned (?:unit|home|suite|condo|apartment)\b|(?:户内|室内|屋内|全屋|套内).{0,8}(?:空调|冷气|制冷)/i.test(
      text,
    )
  )
    return 'yes'
}

const criteria = {
  ac: {
    label: '户内制冷',
    clue: /\b(?:AX1|AY1|AQ4|AQ5|a\s*\/?\s*c)\b|air[- ]?cond|heat pump|geothermal|cooling|空调|制冷|冷气|热泵/i,
    next: '请确认本 Unit 已安装且能制冷。设备、标签和公共区域冷气只作线索。',
    claim: coolingClaim,
  },
  ocean: {
    label: '海景',
    clue: /\bBI[48]\b|ocean|sea[ -]view|views? of (?:the )?sea\b|water|river|lake|海景|水景|河景|湖景/i,
    next: '请核实海景范围和观看位置，确认客户是否接受局部海景。',
    claim(text) {
      if (!/\b(?:ocean|sea)[ -]views?\b|views? of (?:the )?(?:ocean|sea)\b|海景/i.test(text)) return
      if (/public|shared|rooftop|amenit|common|partial|peek|公共|局部|部分/i.test(text)) return
      if (
        /\b(?:no|without) (?:an? )?(?:(?:ocean|sea)[ -]views?|views? of (?:the )?(?:ocean|sea))\b|(?:无|没有|看不到|不带)海景/i.test(
          text,
        )
      )
        return 'no'
      if (/\b(?:not|no|without|nearby|future|blocked|obstructed)\b|n['’]t\b|不|没有/i.test(text)) return
      if (
        /living room|private balcony|from (?:the |your )?(?:unit|balcony|suite)|客厅|私家阳台/i.test(
          text,
        )
      )
        return 'yes'
    },
  },
  foreclosure: {
    label: '法拍房',
    clue: /\bAB4\b|foreclos|court|法拍|法院/i,
    next: '请核实交易性质。法院下令出售也可能有其他原因。',
    claim(text) {
      if (/\b(?:not|no|non)[ -]+(?:a )?foreclosure\b|非法拍房|不是法拍/i.test(text)) return 'no'
      if (/subject to|avoid|before|pre[- ]?foreclosure|预计/i.test(text)) return
      if (
        /^\s*(?:this (?:is|property is) (?:a )?)?foreclosure(?: sale| listing| property)?\s*$|^法拍房$/i.test(
          text,
        )
      )
        return 'yes'
    },
  },
  dock: {
    label: '私人码头',
    clue: /\bAO(?:12|22)\b|dock|moorage|marina|waterfront|码头|泊位/i,
    next: '请核实码头归属和独享使用权。临水、共用或邻近码头不足以确认。',
    claim(text) {
      if (/dock (?:fees?|restrictions?|permits?)\b|码头费用/i.test(text)) return
      if (
        /\b(?:no|without|does not have|doesn['’]t have) (?:(?:a|its|your) )?(?:own )?private dock\b|(?:没有|无|不带)(?:自带)?(?:私人|独享)码头/i.test(
          text,
        )
      )
        return 'no'
      if (
        /shared|common|nearby|public|future|\b(?:no|not|without|build|can)\b|n['’]t\b|共用|附近|公共|没有|不能|并非|不是|可建/i.test(
          text,
        )
      )
        return
      if (
        /private dock.{0,35}exclusive use|exclusive use of (?:a |the )?private dock|own private dock|自带独享码头/i.test(
          text,
        )
      )
        return 'yes'
    },
  },
  development: {
    label: '开发潜力',
    clue: /rezon|develop|subdivi|assembl(y|age)|multiplex|开发|分地|改建/i,
    next: '请向市政府核对用途、地块限制和审批要求。分区和开发潜力均不代表获批。',
  },
}

function checkFeature(listing, key) {
  const rule = criteria[key]
  const evidence = []
  const statuses = new Set()
  if (typeof listing[key] === 'boolean') {
    statuses.add(verdict(listing[key]))
    evidence.push(['核实字段', listing[key] ? '是' : '否'])
  }
  for (const [name, raw] of [
    ['Features', listing.features],
    ['View', key === 'ocean' && listing.view],
    ['Public Remarks', listing.remarks],
  ]) {
    if (!raw) continue
    const hits = sentences(raw).filter((sentence) => rule.clue.test(sentence))
    if (!hits.length) continue
    evidence.push([name, hits.join('。')])
    if (name === 'Public Remarks' && rule.claim) {
      for (const hit of hits) {
        if (/[?？]/.test(hit)) continue
        // Keep qualifiers attached unless both clauses mention the same feature independently.
        const clauses = hit.split(/[,，]|\bbut\b|但是?/i).filter((part) => rule.clue.test(part))
        for (const part of clauses.length > 1 ? clauses : [hit]) {
          if (tentative.test(part)) continue
          const claim = rule.claim(part.trim())
          if (claim) statuses.add(claim)
        }
      }
    }
  }
  const status = statuses.size > 1 ? 'conflict' : [...statuses][0] || 'unknown'
  const detail = evidence.map(([name, text]) => name + ' · ' + text.trim())
  if (status === 'conflict') detail.push('证据冲突，请复查。')
  if (status === 'unknown' || key === 'development') detail.push(rule.next)
  return {
    label: rule.label,
    status,
    hasLead: !!evidence.length || (key === 'development' && !!(listing.zoneHint || listing.zone)),
    source:
      evidence.map(([name]) => name).join(' · ') ||
      (key === 'ocean' ? 'Features · View · Public Remarks' : 'Features · Public Remarks'),
    detail: detail.join('。'),
  }
}

function checkArea(listing, key, expected) {
  const school = key === 'school'
  const value = knownValue(listing[key])
  const hint = knownValue(listing[key + 'Hint'])
  const canonical = (name) =>
    school
      ? keyOf(name)
          .replace(/['’]/g, '')
          .replace(/school$/, '')
      : keyOf(name)
  const requested = canonical(expected)
  const actual = canonical(value)
  const level = /(?:secondary|elementary)$/
  const matches = requested === actual || (school && requested === actual.replace(level, ''))
  const missingLevel = school && !matches && actual === requested.replace(level, '')
  const year = school && listing.schoolYear ? '（' + listing.schoolYear + '）' : ''
  const next = school ? '请按门牌和适用学年核对 School Locator。' : '请到市政府核实地块及现行分区。'
  return {
    hasLead: !!hint || missingLevel,
    label: (school ? '学区 · ' : '分区 · ') + expected,
    status: actual && !missingLevel ? verdict(matches) : 'unknown',
    source: value
      ? school
        ? '学区核实字段'
        : '分区核实字段'
      : hint
        ? '地图初筛'
        : school
          ? 'School Locator'
          : 'Zoning',
    detail: value
      ? value +
        year +
        (missingLevel ? '。未注明小学或中学。' + next : school && !year ? '。请复核适用学年。' : '')
      : (hint ? '地图提示 ' + hint + '，仅作线索。' : '') + next,
  }
}

export function evaluate(listing, filters = emptyFilters(), overrides = {}) {
  const checks = []
  function basic(key, label, value, satisfied) {
    const detail = knownValue(value)
    checks.push({
      key,
      label,
      source: '挂牌资料',
      status: detail ? verdict(satisfied) : 'unknown',
      detail: detail || '未提供',
    })
  }
  const registeredCity = clean(listing.city).replace(/,?\s+BC$/i, '')
  const city = cityNames.get(normalize(registeredCity)) || registeredCity
  if (filters.cities?.length) {
    const parent = {
      'South Surrey': 'Surrey',
      Tsawwassen: 'Delta',
      Ladner: 'Delta',
      'Vancouver West': 'Vancouver',
      'Vancouver East': 'Vancouver',
    }
    const inArea = filters.cities.some(
      (name) =>
        normalize(name) === normalize(city) ||
        name === parent[city] ||
        (parent[name] === city && normalize(listing.area) === normalize(name)),
    )
    const uncertain = !inArea && filters.cities.some((name) => parent[name] === city)
    basic('cities', '区域', city, inArea)
    if (uncertain)
      Object.assign(checks.at(-1), { status: 'unknown', detail: city + ' · 缺少社区范围，请核实。' })
  }
  if (filters.type) basic('type', '房型', listing.type, listing.type === filters.type)
  if (filters.mode) basic('mode', '买租', listing.mode, listing.mode === filters.mode)
  if (listing.status) {
    const active = /^(?:a|active|available|active listing|在售|可租)$/i.test(clean(listing.status))
    const closed =
      /^(?:s|sold|rented|leased|expired|cancelled|canceled|terminated|withdrawn|inactive|off market|已售|已租)$/i.test(
        clean(listing.status),
      )
    basic('status', '挂牌状态', listing.status, active)
    if (!active && !closed)
      Object.assign(checks.at(-1), {
        status: 'unknown',
        detail: listing.status + ' · 请复核挂牌是否仍然可用。',
      })
  }
  for (const key of ['minPrice', 'maxPrice']) {
    const limit = filters[key]
    if (!positive(limit)) continue
    const lower = key === 'minPrice'
    const difference = lower ? limit - listing.price : listing.price - limit
    let detail = positive(listing.price) ? money(listing.price) : ''
    if (detail && difference > 0)
      detail += (lower ? '，低于下限 ' : '，超出上限 ') + money(difference) + ' CAD'
    basic(key, lower ? '预算下限' : '预算上限', detail, difference <= 0)
  }
  const minYear = validYear(filters.minYear)
  const maxYear = validYear(filters.maxYear)
  if (minYear || maxYear) {
    const year = validYear(listing.yearBuilt)
    basic('yearBuilt', '建造年份', year || '', year >= minYear && (!maxYear || year <= maxYear))
  }
  if (filters.beds)
    basic(
      'beds',
      '卧室',
      Number.isFinite(listing.beds) ? String(listing.beds) : '',
      listing.beds >= filters.beds,
    )
  if (filters.baths)
    basic(
      'baths',
      '卫浴',
      Number.isFinite(listing.baths) ? String(listing.baths) : '',
      listing.baths >= filters.baths,
    )
  const basicCount = checks.length

  function special(key, check) {
    const manual = overrides[key]
    if (manual === 'yes' || manual === 'no') {
      check.source = 'Realtor · ' + check.source
      check.detail =
        (manual === 'yes' ? 'Realtor 已确认。' : 'Realtor 已否定。') +
        '以下为核实前的记录。' +
        check.detail
      check.status = manual
    }
    checks.push({ key, ...check })
  }
  if (filters.directions?.length) special('directions', checkDirection(listing, filters.directions))
  if (filters.school) special('school', checkArea(listing, 'school', filters.school))
  if (filters.discount) special('discount', checkDiscount(listing, filters))
  if (filters.zone) special('zone', checkArea(listing, 'zone', filters.zone))
  for (const key of Object.keys(criteria)) if (filters[key]) special(key, checkFeature(listing, key))

  const required = checks.filter(
    (check, index) => index < basicCount || !filters.preferences?.includes(check.key),
  )
  const extra = required.slice(basicCount)
  let group = 'match'
  if (required.some((check) => check.status === 'no')) group = 'no'
  else if (required.some((check) => check.status === 'conflict')) group = 'review'
  else if (
    extra.length &&
    extra.every((check) => check.status === 'unknown' && !check.hasLead) &&
    required.slice(0, basicCount).every((check) => check.status === 'yes')
  )
    group = 'unknown'
  else if (required.some((check) => check.status === 'unknown')) group = 'review'
  return { group, checks }
}

const removePattern =
  /取消|去掉|移除|去除|删除|不想要|不要|不需要|不用|无需|不要求|不限|不限制|不考虑|\b(?:remove|drop|clear|without|exclude|no|not|ignore)\b/i
const addPattern =
  /加上|加入|添加|也行|也可以|也可|也要|也接受|再加|扩大|\b(?:add|include|also|too|as well)\b/i
const preferPattern =
  /最好|优先|偏好|尽量|加分|可选|有更好|非必须|不强求|\b(?:prefer(?:red|ably)?|optional|ideally|nice to have)\b/i
const requirePattern = /必须|一定|硬性|必需|必备|\b(?:must|required?|mandatory)\b/i
const featurePatterns = {
  ac: /空调|冷气|制冷|\ba\s*\/?\s*c\b|air[- ]?condition(?:ing|ed|ers?)?|\bcooling\b/i,
  ocean: /海景|海边景观|\b(?:ocean|sea)[ -]?views?\b|views? of (?:the )?ocean/i,
  foreclosure: /法拍|法院拍卖|\bcourt[- ]order(?:ed)? sale\b|\bforeclos(?:ure|ures|ed)\b/i,
  dock: /(?:私人|自带|私家|独享|独立)?码头|\b(?:private|exclusive) (?:dock|moorage)\b/i,
  development:
    /开发潜力|投资潜力|可开发|有开发价值|可分地|一改多|一拆多|一分多|\bssmuh\b|\b(?:re)?development (?:potential|opportunit(?:y|ies))\b|\bredevelopable\b/i,
}

function chineseNumber(value) {
  const digits = '零一二三四五六七八九'
  let total = 0
  let n = 0
  for (const ch of value.replace(/两/g, '二')) {
    if (digits.includes(ch)) n = digits.indexOf(ch)
    else {
      total += (n || 1) * { 十: 10, 百: 100, 千: 1000 }[ch]
      n = 0
    }
  }
  return total + n
}

function schoolName(text) {
  if (/\bsemiahmoo\s+elementary\b/i.test(text)) return 'Semiahmoo Elementary'
  if (/\bsemiahmoo\b|塞米亚姆|塞米亚穆/i.test(text)) return 'Semiahmoo Secondary'
  const match = text.match(/\b(?:[a-z]+[ .'-]+){1,4}(?:secondary|elementary)(?: school)?\b/i)
  if (match)
    return match[0]
      .replace(
        /^.*\b(?:the|in|for|school|want|add|prefer|include|near|at|and|only|house|condo|townhouse)\s+/i,
        '',
      )
      .replace(/ school$/i, '')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  return ''
}

const resetPattern = /^(?:清空|重置)(?:全部|所有)?(?:条件|筛选|过滤器)?$|^reset(?: all| filters)?$/i
const newBrief =
  /^(?:请|麻烦)?(?:帮我|帮忙|给我|我想|我需要|想|我要)?(?:找|搜|查找|买一套|求租)|^(?:(?:please|can you|help me|i want to)\s+)*(?:find|search|show me|looking for|i['’]?m looking for)\b/i
const explicitNew =
  /重新(?:找|搜)|新(?:的)?(?:搜索|需求|客户|一单)|从头(?:找|搜)|\bnew (?:search|client)\b/i
const refinement =
  /(?:不变|照旧|沿用|仍然|保持|保留|原来|之前|只改|改为|改成|换成|改到|调到|放宽|再找|再看|去掉|取消|移除)|\b(?:keep|same|switch|instead|change|adjust|remove|increase|decrease)\b/i
const propertyType =
  /独立(?:屋|房)|别墅|联排|排屋|公寓|\b(?:condos?|condominium|apartments?|town ?(?:houses?|homes?)|houses?|detached|single[- ]family)\b/i

// A new brief starts clean. Changes to existing filters are deliberately incremental.
function startsFresh(text, scope) {
  if (scope !== 'auto') return scope === 'new'
  if (explicitNew.test(text)) return true
  if (refinement.test(text)) return false
  if (newBrief.test(text)) return true
  return !addPattern.test(text) && propertyType.test(text) && !!text.match(cityPattern)
}

// A monthly rent and a sale price cannot share a numeric limit.
export function withMode(current, mode) {
  if (!mode || !current.mode || current.mode === mode) return { ...current, mode }
  return {
    ...current,
    mode,
    minPrice: 0,
    maxPrice: 0,
    assessmentYear: 0,
    discount: 0,
    preferences: current.preferences.filter((k) => k !== 'discount'),
  }
}

export function validateFilters(f) {
  if (f.minPrice && f.maxPrice && f.minPrice > f.maxPrice) return '预算下限不能超过上限。'
  if (f.minYear && f.maxYear && f.minYear > f.maxYear) return '建造年份的起始年不能晚于结束年。'
  if ((f.minYear && !validYear(f.minYear)) || (f.maxYear && !validYear(f.maxYear)))
    return '请填写有效的四位建造年份。'
  if (f.mode === 'rent' && f.discount) return '月租不能和评估总额比较，请移除估值条件。'
  if (f.assessmentYear && !f.discount) return '请同时设置低于评估价的百分比。'
  if (f.assessmentYear && !/^(19|20)\d{2}$/.test(f.assessmentYear)) return '请填写四位评估年份。'
  return ''
}

export function readSearch(text, current = emptyFilters(), scope = 'auto') {
  const raw = normalize(text)
  if (resetPattern.test(raw.replace(/[。.!！]+$/, '')))
    return { filters: emptyFilters(), fresh: true, warnings: [], reset: true }
  const previous = { ...emptyFilters(), ...current }
  if (
    scope !== 'new' &&
    !refinement.test(raw) &&
    !addPattern.test(raw) &&
    /为什么|为啥|怎么才|怎么只有|只有.{0,10}套|其他的?房|其它的?房|还有别的|还有更多|还有吗|还剩几套|筛掉|排除原因|筛选明细|结果解释|\b(?:why|what about the (?:rest|others)|any (?:more|others)|how many (?:results|matches)|explain (?:the )?results)\b/i.test(
      raw,
    )
  )
    return { filters: previous, explain: true, warnings: [] }
  const year = parseYear(raw)
  const fresh = startsFresh(year.rest, scope)
  const warnings = [...year.warnings]
  const base = fresh ? emptyFilters() : previous
  const normalized = year.rest
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
    .replace(/東/g, '东')
    .replace(/萬/g, '万')
    .replace(/衛/g, '卫')
    .replace(
      /[零一二两三四五六七八九十百千]+(?=\s*(?:房|床|卧|室|卫|浴|万|个卧|个卫|[到至~–—-]\s*[零一二两三四五六七八九十百千\d]+\s*万))/g,
      chineseNumber,
    )
    .replace(/no more than/gi, 'up to')
    .replace(
      /(?<=\S)\s*(?=(?:空调|冷气|海景|朝向|学区|预算|价格|方向|房型)\s*(?:不限|不要求|无所谓|不变))/g,
      ',',
    )
    .replace(/no less than/gi, 'at least')
    .replace(/百分之([零一二两三四五六七八九十百]+)/g, (_, n) => chineseNumber(n) + '%')
    .replace(/百分之(\d+(?:\.\d+)?)/g, '$1%')
    .replace(/\b(?:don['’]t|do not)(?: want| need| require)?\b/gi, 'without')
    .replace(
      /(?<=\S)\s*(?=(?:最好|偏好|必须[有带]|一定要有|不需要|无需|不用|不要(?!求|了)|不想要|去掉|取消)\s*\S|\b(?:without|preferably|remove|exclude|ideally|optional|must have|no)\s)/gi,
      ',',
    )
  const rent = /出租|租房|租金|月租|求租|整租|租\s*\d|\b(?:rent|rentals?|lease)\b/i.test(normalized)
  const sale = /在售|出售|买房|购买|\b(?:sale|buy|purchase)\b/i.test(normalized)
  const mode = rent ? 'rent' : sale ? 'sale' : ''
  const result = { ...withMode(base, mode || base.mode), ...year.patch }
  if (rent && sale) warnings.push('买卖和出租请分两次搜索。')
  const ignored = new Set()
  const unsupported = [
    [/停车|车位|车库|\b(?:garage|parking)\b/i, '车位'],
    [/宠物|\bpets?\b/i, '宠物规定'],
    [/管理费|物业费|\bstrata fees?\b/i, '管理费'],
    [/平方|尺|\b(?:sq\.?\s*ft|sqft|ft2)\b/i, '面积'],
    [
      /通勤|车程|地铁|步行|高速|墓地|铁路|火车|高压线|靠近|分钟|公里|距离|远离|\d+\s*(?:米|km\b)|\b(?:commute|minutes?|skytrain)\b/i,
      '距离或通勤',
    ],
    [/翻新|装修|\brenovat/i, '翻新年份或装修'],
    [/房龄|楼龄|屋龄|\byears? old\b/i, '房龄（可改用建造年份）'],
    [/大门|正门|入户门|阳台朝|\b(?:front door|balcony facing)\b/i, '大门或阳台朝向'],
    [/风水|路冲|坡度|三角形/, '风水或地形'],
    [/(?:最多|恰好|正好|只要|exactly|at most)\s*\d+\s*(?:房|卧|卫|浴|bed|bath)/i, '房卫数上限或精确值'],
  ]
  for (const [pattern, name] of unsupported) if (pattern.test(normalized)) ignored.add(name)
  if (
    /(?:不能|不可|不得|排除|不要是|不是|非)(?:有|是|带|为)?(?:法拍|朝|空调|海景|公寓|独立屋|联排)|\b(?:must not|no foreclosures?|not a foreclosure|exclude foreclosures?)\b/i.test(
      normalized,
    )
  )
    ignored.add('排除指定特征')
  const preferences = new Set(result.preferences)
  const locations = []
  let addCities = false
  let directionSeen = false
  const typesSeen = new Set()
  const schoolsSeen = new Set()
  for (let clause of normalized
    .split(/[,。;!?？\n]+/)
    .map(clean)
    .filter(Boolean)) {
    if (/^(?:预算|价格|学区|方向|朝向|地区|房型|空调|其他|其它|其余).{0,6}不变$/.test(clause)) continue
    const keep = /不变|保持|照旧|unchanged|keep (?:the )?same/i.test(clause)
    const remove = removePattern.test(clause)
    const add = addPattern.test(clause)
    const prefer = preferPattern.test(clause)
    function setSpecial(key, value) {
      result[key] = value
      if (prefer && value && (!Array.isArray(value) || value.length)) preferences.add(key)
      else if (!value || requirePattern.test(clause) || (Array.isArray(value) && !value.length))
        preferences.delete(key)
    }
    const school = schoolName(clause)
    const hard = clause.match(/(?:必须[有带]|一定要有|\bmust have\b)\s*(.+)/i)
    if (
      hard &&
      !school &&
      !Object.values(featurePatterns).some((pattern) => pattern.test(hard[1])) &&
      !propertyType.test(hard[1]) &&
      !/\d|朝|向|facing|exposure/i.test(hard[1]) &&
      !ignored.size
    )
      ignored.add('「' + hard[1].slice(0, 40) + '」')
    clause = clause.replace(/塞米亚姆|塞米亚穆/g, ' ')
    if (school || /学区|catchment/i.test(clause)) {
      if (remove && !keep) setSpecial('school', '')
      else if (school) {
        schoolsSeen.add(school)
        setSpecial('school', school)
      }
      if (school) clause = clause.replace(school.toLowerCase(), ' ')
      else if (!remove && !keep && !schoolName(normalized)) ignored.add('学区名（可在筛选里手填）')
    }
    clause = clause.replace(cityPattern, (alias) => {
      const city = cityNames.get(alias.toLowerCase())
      if (remove && !keep) result.cities = result.cities.filter((name) => name !== city)
      else {
        locations.push(city)
        addCities ||= add
      }
      return ' '
    })
    if (remove && /地区|区域|城市|cities|city|area/i.test(clause) && !keep) result.cities = []
    for (const [type, pattern] of [
      ['condo', /\b(?:condos?|condominium|apartments?)\b|公寓/i],
      ['townhouse', /\btown ?(?:houses?|homes?)\b|联排|排屋/i],
      ['house', /(?<!town )\bhouses?\b|\b(?:detached|single[- ]family)\b|独立(?:屋|房)|别墅/i],
    ]) {
      if (!pattern.test(clause)) continue
      if (!remove) typesSeen.add(type)
      if (remove && result.type !== type) continue
      result.type = remove ? '' : type
    }
    if (remove && /房型|物业类型|property type/i.test(clause)) result.type = ''
    const price = parseBudget(clause, result.mode)
    if (price) {
      if (Object.values(price).some((v) => !Number.isSafeInteger(v) || v <= 0))
        warnings.push('请填写有效的预算金额。')
      else Object.assign(result, price)
    } else if (remove && /预算|价格|上限|下限|budget|price/i.test(clause) && !keep) {
      if (!/上限/.test(clause)) result.minPrice = 0
      if (!/下限/.test(clause)) result.maxPrice = 0
    }
    const beds = clause.match(
      /(?<!\d)(\d{1,2})\s*\+?[- ]*(?:个?卧(?:室)?|房|床|室|beds?(?:rooms?)?\b|br\b|bdrms?\b)/i,
    )
    const baths = clause.match(
      /(?<!\d)(\d{1,2}(?:\.5)?)\s*\+?[- ]*(?:个?卫|浴|baths?(?:rooms?)?\b|ba\b)/i,
    )
    if (beds) result.beds = Number(beds[1])
    else if (remove && /卧室|房数|bedroom/i.test(clause)) result.beds = 0
    if (baths) result.baths = Number(baths[1])
    else if (remove && /卫生间|卫浴|浴室|bath/i.test(clause)) result.baths = 0

    const found = parseDirections(
      clause
        .replace(/(?:大门|正门|入户门|阳台)朝向?[东西南北]+/g, '')
        .replace(/[’']s\b|\b(?:r|s)-\d+|东西(?!向|面|朝)/gi, ''),
    )
    if (found.length && !(keep && /朝向|方向/.test(clause))) {
      if (
        remove &&
        /不要|不想要|exclude|without/i.test(clause) &&
        !found.some((d) => result.directions.includes(d))
      )
        ignored.add('排除指定朝向')
      const values = remove
        ? result.directions.filter((code) => !found.includes(code))
        : unique([...(add || directionSeen ? result.directions : []), ...found])
      setSpecial('directions', values)
      directionSeen = true
    } else if (remove && /朝向|方向|exposure|facing|direction/i.test(clause) && !keep)
      setSpecial('directions', [])

    for (const [key, pattern] of Object.entries(featurePatterns)) {
      const mention = pattern.exec(clause)
      if (!mention) continue
      const before = clause.slice(0, mention.index)
      const after = clause.slice(mention.index + mention[0].length)
      if (/^\s*(?:不变|保持|照旧|unchanged)/.test(after)) continue
      const negated =
        removePattern.test(before.split(/但|而是|\bbut\b/).at(-1)) ||
        /(?:没有|无|不带|不含|不要有)\s*$/.test(before) ||
        /^\s*(?:不限|无所谓|不要求|可不要|也不要|不要|不需要|不用|取消|不做要求|is not required)/.test(
          after,
        )
      setSpecial(key, !negated)
    }
    const zone = clause.match(
      /(?:分区|区划|zoning|zoned|zone)\s*(?:是|为|为?[:=]|is|of)?\s*([a-z]{1,4}[- ]?\d+(?:-[a-z\d]+)?[a-z]?)\b|\b((?:r[smta]?|cd|c|m)-?\d+[a-z]?)\b/i,
    )
    if (zone) setSpecial('zone', remove ? '' : (zone[1] || zone[2]).toUpperCase().replace(/ /g, ''))
    else if (remove && /分区|zoning|zone/i.test(clause)) setSpecial('zone', '')
    if (/评估|估值|估价|assessment|assessed/i.test(clause)) {
      const year = clause.match(/\b(20\d{2})\b/)
      const discount = clause.match(/(\d+(?:\.\d+)?)\s*%/)
      if (year) result.assessmentYear = Number(year[1])
      if (discount && (Number(discount[1]) > 100 || /高于|超过评估|above|over assessment/.test(clause)))
        warnings.push('目前只能筛选低于评估价 0–100% 的房源。')
      if (
        discount &&
        Number(discount[1]) <= 100 &&
        !/高于|超过评估|above|over assessment/.test(clause)
      ) {
        setSpecial('discount', Number(discount[1]))
      } else if (remove && !keep) {
        setSpecial('discount', 0)
        result.assessmentYear = 0
      } else if (!keep && !result.discount && !year) {
        warnings.push('请注明低于评估价的百分比，例如 15%。')
      }
    }
  }
  if (locations.length) result.cities = unique([...(addCities ? result.cities : []), ...locations])
  if (schoolsSeen.size > 1) warnings.push('一次只能指定一所学校。')
  if (
    result.directions.length &&
    ((result.type === 'house' && /客厅|living (?:area|room)/i.test(normalized)) ||
      (result.type === 'condo' && /后院|back ?yard|rear yard/i.test(normalized)))
  )
    warnings.push('目前独立屋只能核对后院朝向，公寓只能核对客厅朝向。')
  if (typesSeen.size > 1) warnings.push('一次只能筛一种房型，请选一种。')
  if (
    !result.mode &&
    (Math.max(result.minPrice, result.maxPrice) >= 100_000 ||
      (fresh &&
        (result.discount ||
          result.development ||
          result.foreclosure ||
          ((result.type || result.cities.length) &&
            (scope === 'new' || newBrief.test(raw) || explicitNew.test(raw))))))
  )
    result.mode = 'sale'
  result.preferences = [...preferences]
  const problem = validateFilters(result)
  if (problem) warnings.push(problem)
  if (ignored.size) warnings.push('还不能自动筛选' + [...ignored].join('、') + '。')
  const empty = emptyFilters()
  const noCriteria =
    fresh && Object.keys(empty).every((k) => JSON.stringify(result[k]) === JSON.stringify(empty[k]))
  if (noCriteria && !warnings.length) warnings.push('没能识别新的搜索条件。')
  return { filters: warnings.length ? previous : result, fresh, warnings }
}

export function parseChat(text, current, scope) {
  return readSearch(text, current, scope).filters
}
