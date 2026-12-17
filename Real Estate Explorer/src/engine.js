// Pure local rules. A missing field, a clue and a verified negative mean different things.
export function emptyFilters() {
  return {
    cities: [],
    type: '',
    mode: '',
    maxPrice: 0,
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
    /\b(?:no|not|unknown|unconfirmed)\b|未知|不确定|待核实/i.test(value) ? '' : value
  const field = known(yard ? listing.rear : listing.exposure)
  const tagPattern = new RegExp('\\b' + prefix + '[1-8]\\b', 'gi')
  const tags = listing.mode === 'rent' ? [] : clean(listing.features).match(tagPattern) || []
  add(yard ? 'Rear Yard' : 'Exposure', parseDirections([field, ...tags].join(' '), prefix))
  if (listing.planMatched !== false && listing.planHasNorth !== false) {
    if (yard) add('地块图', parseDirections(known(listing.yardDirection)))
    else add('Floor Plan', parseDirections(known(listing.planDirection)))
  }
  const room = yard ? '(?:back ?yard|rear yard|后院)' : '(?:living (?:room|area)|客厅)'
  const compass = '(?:south|north)[ -]?(?:east|west)|north|east|south|west|[东西][南北]|[东西南北]'
  const direct = new RegExp(
    room +
      '\\s*(?:faces?|facing|is|朝向?|向)\\s*(' +
      compass +
      ')|(' +
      compass +
      ')[ -]?(?:facing|向)\\s*' +
      room,
    'gi',
  )
  for (const match of clean(listing.remarks).matchAll(direct)) {
    if (!/(?:not|no|不|非)\s*$/i.test(match.input.slice(0, match.index))) {
      add('Public Remarks', parseDirections(match[1] || match[2]))
    }
  }
  if (!evidence.length)
    return {
      label,
      status: 'unknown',
      source: yard ? 'Rear Yard · Public Remarks' : 'Exposure · Public Remarks · Floor Plan',
      detail: yard
        ? '缺少后院方向，请核对地块、门牌与前后院。'
        : '请核对同一 Unit 的图纸、指北针和客厅窗户。',
    }
  const common = evidence.reduce(
    (values, current) => values.filter((value) => current.values.includes(value)),
    evidence[0].values,
  )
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
    source: unique(evidence.map((e) => e.source)).join(' · '),
    status: common.length ? verdict(matched) : 'conflict',
    detail:
      detail +
      (!common.length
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
  if (
    /\bno (?:in[- ](?:suite|unit) )?(?:a\/?c|air conditioning|cooling)\b|without (?:a\/?c|air conditioning)|(?:a\/?c|air conditioning) (?:is )?not installed|(?:无|没有|不带)(?:空调|冷气)/i.test(
      text,
    )
  )
    return 'no'
  if (
    /\b(?:not|no|possible|allowed|ready|optional|available|rough|future|pre[- ]?wired|portable|add|potential|can|could|may|permit(?:ted)?|upgrade|prohibited|pending|unconfirmed)\b|provision|hook[- ]?up|to be confirmed|预留|加装|允许|可以安装|不支持|待确认|待核实/i.test(
      text,
    )
  )
    return
  const before = text.slice(0, equipment.index).trim()
  const after = text.slice(equipment.index + equipment[0].length).trim()
  if (
    /\b(?:in[- ](?:unit|suite|home)|(?:unit|suite|home|condo|apartment) (?:is|has|features|includes|offers|comes with|with))(?: (?:central|individual|installed|ductless|new|built-in))?$/i.test(
      before,
    )
  )
    return 'yes'
  if (
    /^(?:installed )?(?:in[- ]|throughout )(?:this |the |your )?(?:unit|home|suite|condo|apartment)\b/i.test(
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
    clue: /\b(?:AX1|AY1|AQ4|AQ5|a\/?c)\b|air[- ]?cond|heat pump|geothermal|cooling|空调|制冷|冷气|热泵/i,
    next: '请确认本 Unit 已安装且能制冷。设备、标签和公共区域冷气只作线索。',
    claim: coolingClaim,
  },
  ocean: {
    label: '海景',
    clue: /\bBI[48]\b|ocean|sea view|water|river|lake|海景|水景|河景|湖景/i,
    next: '请核实海景范围和观看位置，确认客户是否接受局部海景。',
    claim(text) {
      if (!/ocean views?|sea views?|views? of (?:the )?(?:ocean|sea)|海景/i.test(text)) return
      if (/public|shared|rooftop|amenit|common|partial|peek|potential|公共|局部|部分/i.test(text)) return
      if (/\bno (?:ocean|sea) view|无海景/i.test(text)) return 'no'
      if (/\b(?:not|no|possible|may|nearby|could)\b|不|没有/i.test(text)) return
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
      if (/potential|subject to|possible|avoid|before|pre[- ]?foreclosure|可能|预计/i.test(text)) return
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
      if (
        /shared|common|nearby|potential|public|future|possible|no |not |共用|附近|公共|没有|不能/i.test(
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
    const hits = clean(raw)
      .split(/[。；;\n]|[.!?](?=\s|$)/)
      .filter((sentence) => rule.clue.test(sentence))
    if (!hits.length) continue
    evidence.push([name, hits.join('。')])
    if (name === 'Public Remarks' && rule.claim) {
      for (const hit of hits) {
        const claim = rule.claim(hit)
        if (claim) statuses.add(claim)
      }
    }
  }
  const status = statuses.size > 1 ? 'conflict' : [...statuses][0] || 'unknown'
  const detail = evidence.map(([name, text]) => name + ' · ' + text.trim())
  if (status === 'conflict') detail.push('核实字段与原文冲突，请复查。')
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
  const value = clean(listing[key])
  const hint = clean(listing[key + 'Hint'])
  const canonical = (name) => keyOf(name).replace(/school$/, '')
  const matches =
    canonical(expected) === canonical(value) ||
    (school &&
      !/secondary|elementary/i.test(expected) &&
      canonical(expected) === canonical(value).replace(/secondary|elementary$/, ''))
  const year = school && listing.schoolYear ? '（' + listing.schoolYear + '）' : ''
  const next = school ? '请按门牌和适用学年核对 School Locator。' : '请到市政府核实地块及现行分区。'
  return {
    hasLead: !!hint,
    label: (school ? '学区 · ' : '分区 · ') + expected,
    status: value ? verdict(matches) : 'unknown',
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
      ? value + year + (school && !year ? '。请复核适用学年。' : '')
      : (hint ? '地图提示 ' + hint + '，仅作线索。' : '') + next,
  }
}

export function evaluate(listing, filters = emptyFilters(), overrides = {}) {
  const checks = []
  function basic(key, label, value, satisfied) {
    checks.push({
      key,
      label,
      source: '挂牌资料',
      status: value ? verdict(satisfied) : 'unknown',
      detail: clean(value) || '未提供',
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
  if (filters.maxPrice)
    basic(
      'maxPrice',
      '预算',
      positive(listing.price) ? money(listing.price) : '',
      listing.price <= filters.maxPrice,
    )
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

function parsePrice(text, mode) {
  const amount = text.match(/(?:\$|cad)?\s*(\d+(?:\.\d+)?)\s*(万|千|million\b|[kmw]\b)/i)
  if (amount) {
    const units = { 万: 10000, 千: 1000, k: 1000, w: 10000, m: 1000000, million: 1000000 }
    return Math.round(Number(amount[1]) * units[amount[2]])
  }
  const raw = text.match(
    /(?:\$|加元|cad|预算|租金|月租|挂牌价|上限|不超过|以内|budget|under|up to|max(?:imum)?)\D{0,12}(\d{3,})|\b(\d{4,})\s*(?:以内|以下|加元|元|cad|per month|\/mo)|\b(\d{5,})\b/i,
  )
  if (raw) return Number(raw[1] || raw[2] || raw[3])
  if (mode === 'rent' && !/评估|估值|assessment|assessed|学年/.test(text)) {
    const rent = text.match(/\b(\d{3,4})\b(?!\s*年)/)
    if (rent) return Number(rent[1])
  }
}

function schoolName(text) {
  const match = text.match(/\b(?:[a-z]+[ .'-]+){1,4}(?:secondary|elementary)(?: school)?\b/i)
  if (match)
    return match[0]
      .replace(
        /^.*\b(?:the|in|for|school|want|add|prefer|include|near|at|and|only|house|condo|townhouse)\s+/i,
        '',
      )
      .replace(/ school$/i, '')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  if (/\bsemiahmoo\b|塞米亚姆|塞米亚穆/i.test(text)) return 'Semiahmoo Secondary'
  return ''
}

// Chat is a deterministic filter editor. It never resets unrelated fields or searches beyond the batch.
export function parseChat(text, current = emptyFilters()) {
  const result = { ...emptyFilters(), ...current }
  const normalized = normalize(text)
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
    .replace(/東/g, '东')
    .replace(/萬/g, '万')
    .replace(/衛/g, '卫')
    .replace(/[零一二两三四五六七八九十百千]+(?=\s*(?:房|卧|室|卫|浴|万|个卧|个卫))/g, chineseNumber)
    .replace(/no more than/gi, 'up to')
    .replace(/\b(?:don['’]t|do not)(?: want| need| require)?\b/gi, 'without')
    .replace(
      /(?<=\S)\s*(?=(?:最好|偏好|必须有|不要(?!求|了)|不想要|去掉|取消)\S|\b(?:without|preferably|remove|exclude|ideally|optional)\s)/gi,
      ',',
    )
  if (/^(?:清空|重置)(?:全部|所有)?(?:条件|筛选|过滤器)?$|^reset(?: all| filters)?$/i.test(normalized))
    return emptyFilters()
  const preferences = new Set(result.preferences)
  const locations = []
  let addCities = false
  let directionSeen = false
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
    clause = clause.replace(/塞米亚姆|塞米亚穆/g, ' ')
    if (school || /学区|catchment/i.test(clause)) {
      if (remove && !keep) setSpecial('school', '')
      else if (school) setSpecial('school', school)
      if (school) clause = clause.replace(school.toLowerCase(), ' ')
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
    if (/\b(?:condos?|condominium|apartments?)\b|公寓/i.test(clause)) result.type = remove ? '' : 'condo'
    else if (/\btown ?(?:houses?|homes?)\b|联排|排屋/i.test(clause))
      result.type = remove ? '' : 'townhouse'
    else if (/\b(?:houses?|detached|single[- ]family)\b|独立(?:屋|房)|别墅/i.test(clause))
      result.type = remove ? '' : 'house'
    else if (remove && /房型|物业类型|property type/i.test(clause)) result.type = ''
    if (/出租|租房|租金|月租|求租|整租|租\s*\d|\b(?:rent|rentals?|lease)\b/i.test(clause))
      result.mode = 'rent'
    else if (/在售|出售|买房|购买|\b(?:sale|buy|purchase)\b/i.test(clause)) result.mode = 'sale'
    const price = parsePrice(clause, result.mode)
    if (positive(price)) result.maxPrice = price
    else if (remove && /预算|价格|上限|budget|price/i.test(clause) && !keep) result.maxPrice = 0
    const beds = clause.match(
      /(\d{1,2})\s*\+?[- ]*(?:个?卧(?:室)?|房|室|beds?(?:rooms?)?\b|br\b|bdrms?\b)/i,
    )
    const baths = clause.match(/(\d{1,2}(?:\.5)?)\s*\+?[- ]*(?:个?卫|浴|baths?(?:rooms?)?\b|ba\b)/i)
    if (beds) result.beds = Number(beds[1])
    else if (remove && /卧室|房数|bedroom/i.test(clause)) result.beds = 0
    if (baths) result.baths = Number(baths[1])
    else if (remove && /卫生间|卫浴|浴室|bath/i.test(clause)) result.baths = 0

    const found = parseDirections(clause.replace(/[’']s\b|\b(?:r|s)-\d+|东西(?!向|面|朝)/gi, ''))
    if (found.length && !(keep && /朝向|方向/.test(clause))) {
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
    if (/评估|估值|政府估价|assessment|assessed/i.test(clause)) {
      const year = clause.match(/\b(20\d{2})\b/)
      const discount = clause.match(/(\d+(?:\.\d+)?)\s*%/)
      if (year) result.assessmentYear = Number(year[1])
      if (
        discount &&
        Number(discount[1]) <= 100 &&
        !/高于|超过评估|above|over assessment/.test(clause)
      ) {
        setSpecial('discount', Number(discount[1]))
      } else if (remove && !keep) {
        setSpecial('discount', 0)
        result.assessmentYear = 0
      }
    }
  }
  if (locations.length) result.cities = unique([...(addCities ? result.cities : []), ...locations])
  if (!result.mode && result.maxPrice >= 100_000 && result.maxPrice !== current.maxPrice)
    result.mode = 'sale'
  result.preferences = [...preferences]
  return result
}
