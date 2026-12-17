import { missingValue, directions as paragonDirections } from '../extension/columns.js'
import { assessment, assessmentDetail, dollars as money, validAssessmentYear } from './assessment.js'
import { measurements, parseQuantities, validateQuantities } from './budget.js'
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
    maxBeds: 0,
    baths: 0,
    maxBaths: 0,
    minSqft: 0,
    maxSqft: 0,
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
const knownValue = (value) => (missingValue.test(clean(value)) ? '' : clean(value))
const positive = (value) => Number.isFinite(value) && value > 0
const verdict = (condition) => (condition ? 'yes' : 'no')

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
  Vancouver: ['温哥华市', '温哥华'],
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
export function canonicalCity(value) {
  const name = clean(value)
    .replace(/\s+/g, ' ')
    .replace(/(?:,\s*|\s+)B\.?C\.?$/i, '')
    .trim()
  return cityNames.get(normalize(name)) || name
}
const cityPattern = new RegExp(
  [...cityNames.keys()]
    .sort((a, b) => b.length - a.length)
    .map((alias) => (/^[a-z]/.test(alias) ? '(?<![a-z])' + alias + '(?![a-z])' : alias))
    .join('|'),
  'gi',
)

export const directions = {
  N: '北',
  NE: '东北',
  E: '东',
  SE: '东南',
  S: '南',
  SW: '西南',
  W: '西',
  NW: '西北',
}
const cardinal = { north: 'N', south: 'S', east: 'E', west: 'W' }
const directionPattern =
  /\b(?:(?:south|north)[ -]?(?:east|west)|north|east|south|west|[ns][ew]|[nsew])\b|[东西][南北]|[东南西北]/gi
const compass = '(?:' + directionPattern.source + ')'
const alternativeDirections = new RegExp(compass + '\\s*(?:[,，]\\s*)?(?:or|或是?)\\s*' + compass, 'i')
const ambiguousBearing = /\b[ns][./]\s*[ew]\b|\b(?:south (?:granville|cambie)|north shore|west end)\b/i
const unitFacing = new RegExp(
  compass +
    '(?:[ -]facing (?:condo|unit|apartment|suite|home|residence|penthouse|corner|studio|\\d+[ -]*(?:b(?:ed(?:room)?s?)?|br|bd))\\b| exposure\\b|向(?:公寓|单位))',
  'i',
)

// Keep question marks and the first dot of a spaced bearing like "S. E." in the evidence.
const sentences = (text) =>
  clean(text).split(/[。；;\n]|[.!](?=\s|$)(?!(?<=\b[ns]\.)[ \t]+[ew]\b)|(?<=[?？])/i)
const tentative =
  /[?？]|\b(?:maybe|may|might|could|if|possible|possibly|potential|unknown|unconfirmed|unverified|verify|confirm|pending|planned|tbc|tbd|n\s*\/\s*a|plans? for|subject to|requires? approval)\b|to be (?:confirmed|verified|installed|built)|(?:待|请|自行)(?:核实|确认)|可能|未知|不确定|预计|拟建|待安装|将安装/i
const otherProperty =
  /\b(?:(?:another|other|adjacent|neighbou?ring) (?:units?|homes?|suites?|propert(?:y|ies))|(?:unit|home|suite|residence|apartment|condo) next door|(?:of|for|by) (?:the )?neighbou?rs?)\b|邻居|隔壁/i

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

const codes = ['', ...paragonDirections.map((name) => parseDirections(name)[0])]

export function checkDirection(listing, allowed = Object.keys(directions)) {
  const yard = listing.type === 'house'
  const label = yard ? '后院朝向' : '客厅朝向'
  const evidence = []
  function add(source, values) {
    if (values.length) evidence.push({ source, values })
  }
  const prefix = yard ? 'ai' : 'bb'
  const uncertain = (text = '', index = 0) =>
    tentative.test(text) || alternativeDirections.test(text) || ambiguousBearing.test(text.slice(index))
  // A negative flag applies to its own field or tag. Keep other independent entries.
  const known = (value) =>
    clean(value)
      .split(/[,，](?!\s*(?:or\b|或))|[;；·|\n]/i)
      .filter(
        (part) =>
          !uncertain(part) &&
          !/\b(?:no|not|without|false|off|0)\b|(?:[:=(（-]\s*|\b(?:bb|ai)[1-8]\s+)n\b|不是|不朝|非|否|无|没有/i.test(
            part,
          ),
      )
      .join(',')
      .replace(cityPattern, ' ')
  const raw = clean(yard ? listing.rear : listing.exposure)
  const skipCodes = listing.mode === 'rent' || listing.mode === null
  const field = known(raw).replace(/\b(?:bb|ai)\s*[1-8]\b/gi, (code) => (skipCodes ? '' : code))
  const tagPattern = new RegExp('\\b' + prefix + '[1-8]\\b', 'gi')
  const tags = skipCodes ? [] : known(listing.features).match(tagPattern) || []
  const source = yard ? 'Rear Yard' : 'Exposure'
  const clues = []
  if (listing.recheckExposure && raw) {
    clues.push(source + ' · ' + raw + '，买租已更改，请复核原表的方向代码')
  } else {
    if (uncertain(raw) && parseDirections(raw, prefix).length) clues.push(source + ' · ' + raw)
    add(source, parseDirections([field, ...tags].join(' '), prefix))
  }
  if (listing.planMatched !== false && listing.planHasNorth !== false) {
    if (yard) add('地块图', parseDirections(known(listing.yardDirection)))
    else add('Floor Plan', parseDirections(known(listing.planDirection)))
  }
  const room = yard ? '(?:\\b(?:back ?yard|rear yard)\\b|后院)' : '(?:\\bliving (?:room|area)\\b|客厅)'
  const aspects = compass + '(?:\\s*(?:and|&|/|和|及|、)\\s*' + compass + ')?'
  const direct = new RegExp(
    room +
      '\\s*((?:does |is )?(?:not )?(?:faces?|facing)|is(?: not)?|' +
      '(?:并非|并不|不是|没有|不|非)?(?:朝向?|向)|(?:不是|是)?(?=[东西南北]{1,2}向))\\s*(' +
      aspects +
      ')(?!\\s+of\\b)|(' +
      aspects +
      ')[ -]?(?:facing|向)\\s*的?' +
      room,
    'gi',
  )
  const denied = []
  for (const sentence of sentences(listing.remarks)) {
    const text = sentence
      .replace(/n['’]t\b/gi, ' not')
      .replace(/東/g, '东')
      .replace(cityPattern, ' ')
    // General unit marketing is a lead only. It cannot establish which way the living room faces.
    if (!yard && unitFacing.test(text)) clues.push('Public Remarks · ' + sentence.trim())
    for (const match of text.matchAll(direct)) {
      if (uncertain(text, match.index) || otherProperty.test(text)) {
        clues.push('Public Remarks · ' + sentence.trim())
        break
      }
      const values = parseDirections(match[2] || match[3])
      const before = text.slice(0, match.index)
      if (
        /not|不|非|没有/i.test(match[1]) ||
        /(?:\b(?:not|no|without|neither|nor)(?: a| an| the)?|不|非|没有)\s*$/i.test(before)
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
      hasLead: !!denial || !!clues.length,
      source: yard ? 'Rear Yard · Public Remarks' : 'Exposure · Public Remarks · Floor Plan',
      detail:
        (denial ? denial + '。' : '') +
        (clues.length ? clues.join('。') + '。' : '') +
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
    direction: conflict ? undefined : matched,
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

export const assessGap = (listing, year) => assessment(listing, year).gap

function checkDiscount(listing, comparison) {
  return {
    label: '低于评估价 ≥ ' + comparison.threshold + '%',
    source: 'BC Assessment · List Price',
    status: comparison.gap === null ? 'unknown' : verdict(comparison.meets),
    hasLead: listing.mode !== 'rent' && positive(listing.assessed),
    detail:
      comparison.issue ||
      listing.assessmentYear +
        ' 年评估总额 ' +
        money(listing.assessed) +
        '，挂牌 ' +
        money(listing.price) +
        '。' +
        assessmentDetail(comparison),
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
    /^(?:restrictions?|fees?|surcharges?|rules?|permitted|allowed|required|needed|vents?\b|ducts?\b|outlets?\b|限制|费用)/i.test(
      after,
    )
  )
    return
  if (
    /\bnon-?$|\b(?:no|without|lacks?|does not have|doesn['’]t have|is not|isn['’]t)(?: in[- ](?:suite|unit))?$|(?:无|没有|不含|不带|未|不能|无法)(?:配备|配有|安装|装|提供)?$/i.test(
      before,
    ) ||
    /^(?:(?:is |was )?not (?:yet )?(?:installed|included|provided)|(?:未|没有)(?:安装|配备)|[:：=]\s*(?:n|no|none|false|0|否|无|没有)$)/i.test(
      after,
    )
  )
    return 'no'
  if (
    /\b(?:no|without)\b|无|未|不|没有/i.test(before.split(/[,，]/).at(-1)) ||
    /\b(?:not|allowed|ready|optional|available|rough(?:ed)?|future|disconnected|out of service|pre[- ]?(?:wired|installation)|wiring|outlets?|portable|add|can|permit(?:ted)?|upgrade|prohibited|removed|broken|disabled|non[- ]?functional)\b|n['’]t\b|provision|hook[- ]?up|预留|加装|允许|(?:可|可以|能|计划)(?:安装|装)|不支持|未装|未安装|不能|无法|不可用|可选|已拆|已坏/i.test(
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
    /air[- ]conditioned (?:\d+[ -]?(?:bed(?:room)?s?|br)[, ]+(?:\d+[ -]?baths? )?)?(?:corner(?:-end)? )?(?:unit|home|suite|condo|apartment|residence)\b|(?:户内|室内|屋内|全屋|套内).{0,8}(?:空调|冷气|制冷)/i.test(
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
    clue: /\bBI[48]\b|\bocean\b|\b(?:sea|water(?:front)?|river|lake)[ -]views?\b|views? of (?:the )?(?:sea|water|river|lake)\b|海景|水景|河景|湖景/i,
    viewClue: /\b(?:water|waterfront|river|lake)\b/i,
    next: '请核实海景范围和观看位置，确认客户是否接受局部海景。',
    claim(text) {
      const view = text.match(/\b(?:ocean|sea)[ -]views?\b|views? of (?:the )?(?:ocean|sea)\b|海景/i)
      if (!view) return
      if (/public|shared|rooftop|amenit|common|communal|partial|peek|公共|局部|部分/i.test(text)) return
      if (
        /\b(?:no|without|lacks?|does not have|doesn['’]t have) (?:an? )?(?:(?:ocean|sea)[ -]views?|views? of (?:the )?(?:ocean|sea))\b|(?:无|没有|看不到|不带)海景|海景[:：=]\s*(?:无|没有|否)$/i.test(
          text,
        )
      )
        return 'no'
      if (
        /\b(?:not|no|without|nearby|future|blocked|obstructed|gone)\b|n['’]t\b|不|没有|遮挡/i.test(text)
      )
        return
      // An explicit viewing location takes priority over an unrelated room in the same sentence.
      const after = text.slice(view.index + view[0].length).match(/^\s+from\s+(.+)/i)
      const location = after || text.slice(0, view.index).match(/\bfrom\s+(.+)/i)
      if (
        location &&
        /^(?:the |your |this )?(?:living room|unit|(?:private )?balcony|suite)\b/i.test(location[1])
      )
        return 'yes'
      if (after) return
      if (/living room|private balcony|客厅|私家阳台/i.test(text)) return 'yes'
    },
  },
  foreclosure: {
    label: '法拍房',
    clue: /\bAB4\b|foreclos|\bcourt[- ](?:order(?:ed)?|sale|approv\w*|mandated)\b|(?:order(?:ed)?|sold|approv\w*) by (?:the )?court\b|法拍|法院/i,
    next: '请核实交易性质。法院下令出售也可能有其他原因。',
    claim(text) {
      if (/\b(?:not|no|non)[ -]+(?:a )?foreclosure\b|非法拍房|不是法拍/i.test(text)) return 'no'
      if (/avoid|before|pre[- ]?foreclosure/i.test(text)) return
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

// Scoring, review routing and invalidation of prior decisions share these dependencies.
export const captionChecks = ['ac', 'ocean']
const featureChecks = Object.keys(criteria)
export const textChecks = ['directions', ...featureChecks]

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
    ['公开照片说明', captionChecks.includes(key) && listing.photoCaption],
    ['Public Remarks', listing.remarks],
  ]) {
    if (!raw) continue
    const hits = sentences(raw).filter(
      (sentence) => rule.clue.test(sentence) || (name === 'View' && rule.viewClue?.test(sentence)),
    )
    if (!hits.length) continue
    evidence.push([name, hits.join('。')])
    if (name === 'Public Remarks' && rule.claim) {
      for (const hit of hits) {
        if (/[?？]/.test(hit)) continue
        // Keep qualifiers attached unless both clauses mention the same feature independently.
        const clauses = hit
          .split(/[,，]|\b(?:and|but)\b|但是?|并且/i)
          .filter((part) => rule.clue.test(part))
        for (const part of clauses.length > 1 ? clauses : [hit]) {
          if (tentative.test(part) || otherProperty.test(part)) continue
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

export function schoolMapHint(listing, expected) {
  return knownValue(/elementary/i.test(expected) ? listing.elementaryHint : listing.schoolHint)
}

const areaKey = (name, school) =>
  school
    ? keyOf(name)
        .replace(/['’]/g, '')
        .replace(/school$/, '')
    : keyOf(name)
export function mapDisagrees(row, key) {
  const school = key === 'school'
  const value = knownValue(row[key])
  const hint = school ? schoolMapHint(row, value) : knownValue(row.zoneHint)
  return !!value && !!hint && areaKey(value, school) !== areaKey(hint, school)
}

function checkArea(listing, key, expected) {
  const school = key === 'school'
  const value = knownValue(listing[key])
  const hint = school ? schoolMapHint(listing, expected) : knownValue(listing.zoneHint)
  const requested = areaKey(expected, school)
  const actual = areaKey(value, school)
  const level = /(?:secondary|elementary)$/
  const matches = requested === actual || (school && requested === actual.replace(level, ''))
  const missingLevel = school && !matches && actual === requested.replace(level, '')
  // A verified school for another grade level cannot exclude a property.
  // Keep the explicit same-name level mismatch distinct from another school at a different level.
  const otherLevel =
    school &&
    level.test(actual) &&
    level.test(requested) &&
    actual.match(level)[0] !== requested.match(level)[0] &&
    actual.replace(level, '') !== requested.replace(level, '')
  const year = school && listing.schoolYear ? '（' + listing.schoolYear + '）' : ''
  const next = school ? '请按门牌和适用学年核对 School Locator。' : '请到市政府核实地块及现行分区。'
  const pinWarning = school && listing.schoolPinConflict ? listing.info : ''
  return {
    hasLead: !!hint || missingLevel || otherLevel,
    evidence: otherLevel ? hint : value || hint,
    label: (school ? '学区 · ' : '分区 · ') + expected,
    status: actual && !missingLevel && !otherLevel ? verdict(matches) : 'unknown',
    source: value
      ? school
        ? '学区核实字段'
        : '分区核实字段'
      : hint
        ? '地图初筛'
        : school
          ? 'School Locator'
          : 'Zoning',
    detail:
      (pinWarning ? pinWarning + '。' : '') +
      (otherLevel
        ? value + ' 属于另一学段。' + (hint ? '地图提示 ' + hint + '。' : '') + next
        : value
          ? value +
            year +
            (missingLevel ? '。未注明小学或中学。' + next : school && !year ? '。请复核适用学年。' : '')
          : (hint ? '地图提示 ' + hint + '，仅作线索。' : '') + next),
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
  const city = canonicalCity(listing.city)
  if (filters.cities?.length) {
    const parent = {
      'South Surrey': 'Surrey',
      Tsawwassen: 'Delta',
      Ladner: 'Delta',
      'Vancouver West': 'Vancouver',
      'Vancouver East': 'Vancouver',
    }
    const requested = filters.cities.map(canonicalCity)
    const area = canonicalCity(listing.area)
    const inArea = requested.some(
      (name) =>
        normalize(name) === normalize(city) ||
        name === parent[city] ||
        (parent[name] === city && normalize(area) === normalize(name)),
    )
    const uncertain = !inArea && parent[area] !== city && requested.some((name) => parent[name] === city)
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
  for (const { min: lower, max: upper, field, label: name, unit, step } of measurements) {
    const low = filters[lower] || 0,
      high = filters[upper] || 0
    if (!low && !high) continue
    const n = listing[field]
    const valid = Number.isFinite(n) && (field === 'sqft' ? n > 0 : n >= 0 && Number.isInteger(n / step))
    const range = low && high ? (low === high ? low : low + '–' + high) : low ? '≥ ' + low : '≤ ' + high
    basic(
      field,
      name,
      valid ? n + unit + '，要求 ' + range + unit : '',
      n >= low && (!high || n <= high),
    )
  }
  const basicCount = checks.length

  function special(key, check) {
    const manual = key !== 'discount' && overrides[key]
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
  const comparison = assessment(listing, filters.assessmentYear, filters.discount)
  if (filters.discount) special('discount', checkDiscount(listing, comparison))
  if (filters.zone) special('zone', checkArea(listing, 'zone', filters.zone))
  for (const key of featureChecks) if (filters[key]) special(key, checkFeature(listing, key))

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
  // Review each missing fact once, even when both ends of a price range need it.
  const needs = []
  if (group === 'review' || group === 'unknown') {
    for (const check of required) {
      if (check.status === 'yes') continue
      if (
        check.key === 'minPrice' ||
        check.key === 'maxPrice' ||
        (check.key === 'discount' && comparison.needsPrice)
      ) {
        if (!needs.some((c) => c.key === 'price'))
          needs.push({
            ...check,
            key: 'price',
            label: (listing.mode || filters.mode) === 'rent' ? '月租' : '挂牌价',
          })
      } else needs.push(check)
    }
  }
  return { group, checks, comparison, needs }
}

const removePattern =
  /取消|清除|去掉|移除|去除|删除|不想要|不要|不需要|不用|无需|不要求|不限|无所谓|不考虑|排除|\b(?:remove|drop|clear|without|exclude|no|not|ignore)\b/i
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
  value = value.replace(/两/g, '二').replace(/〇/g, '零')
  if (!/[十百千]/.test(value)) return Number([...value].map((c) => digits.indexOf(c)).join(''))
  let total = 0
  let n = 0
  for (const ch of value) {
    if (digits.includes(ch)) n = digits.indexOf(ch)
    else {
      total += (n || 1) * { 十: 10, 百: 100, 千: 1000 }[ch]
      n = 0
    }
  }
  // Spoken shorthand like 三千五 or 一百二万 omits the last place value.
  const scale = { 千: 100, 百: 10 }[value.at(-2)] || 1
  return total + n * scale
}

function schoolName(text) {
  if (/\bsemiahmoo\s+trail\s+elementary\b/i.test(text)) return 'Semiahmoo Trail Elementary'
  if (/\bsemiahmoo\s*(?:elementary\b|小学)/i.test(text)) return 'Semiahmoo Elementary'
  if (/\bsemiahmoo\b(?!\s+trail)|塞米亚姆|塞米亚穆/i.test(text)) return 'Semiahmoo Secondary'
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

// Inspect every required item, including a second requirement after a recognized
// one. Room counts, dates and prices have already been consumed.
function unknownRequirement(clause) {
  const hard = clause.match(/(?:必须(?:要)?[有带]|一定要有|\bmust have\b)\s*(.+)/i)
  if (!hard) return ''
  let rest = hard[1]
  for (const pattern of Object.values(featurePatterns)) rest = rest.replace(pattern, ' ')
  for (const [, pattern] of propertyTypes) rest = rest.replace(pattern, ' ')
  return rest
    .replace(directionPattern, ' ')
    .replace(
      /室内面积|面积|户内|客厅|后院|朝向?|方向|学区|法拍房|在售|出租|(?:有|带|和|及|的|与|且|并)|\b(?:in[- ]suite|living room|back ?yard|facing|and|a|an|with|in|the|school|catchment)\b/g,
      ' ',
    )
    .replace(/[\s.、&+-]+/g, ' ')
    .trim()
}

const resetPattern = /^(?:清空|重置)(?:全部|所有)?(?:条件|筛选|过滤器)?$|^reset(?: all| filters)?$/i
const newBrief =
  /^(?:请|麻烦)?(?:帮我|帮忙|给我|我想|我需要|想|我要)?(?:找|搜|查找|买一套|求租)|^(?:(?:please|can you|help me|i want to)\s+)*(?:find|search|show me|looking for|i['’]?m looking for)\b/i
const explicitNew =
  /重新(?:找|搜)|新(?:的)?(?:搜索|需求|客户|一单)|从头(?:找|搜)|\bnew (?:search|client)\b/i
const refinement =
  /(?:不变|照旧|沿用|仍然|保持|保留|原来|之前|只改|改为|改成|换成|改到|调到|放宽|再找|再看|去掉|取消|移除)|\b(?:keep|same|switch|instead|change|adjust|remove|increase|decrease)\b/i
const propertyTypes = [
  ['condo', /\b(?:condos?|condominiums?|apartments?)\b|公寓/i],
  ['townhouse', /\btown[ -]?(?:houses?|homes?)\b|联排|排屋/i],
  ['house', /(?<!town[ -])\bhouses?\b|\b(?:detached|single[- ]family)\b|独立(?:屋|房)|别墅/i],
]

// A new brief starts clean. Changes to existing filters are deliberately incremental.
function startsFresh(text, scope) {
  if (scope !== 'auto') return scope === 'new'
  if (explicitNew.test(text)) return true
  if (refinement.test(text)) return false
  if (newBrief.test(text)) return true
  return (
    !addPattern.test(text) &&
    propertyTypes.some(([, pattern]) => pattern.test(text)) &&
    !!text.match(cityPattern)
  )
}

// A monthly rent and a sale price cannot share a numeric limit.
export function withMode(current, mode) {
  if (current.mode === mode || (current.mode !== 'rent' && mode !== 'rent')) return { ...current, mode }
  return {
    ...current,
    mode,
    minPrice: 0,
    maxPrice: 0,
    assessmentYear: 0,
    discount: 0,
    preferences: (current.preferences || []).filter((k) => k !== 'discount'),
  }
}

// A required BC Assessment comparison is a sale search, even on a mixed import.
// Leave an explicit rent request intact so validation can flag the contradiction.
export function withAssessmentScope(f) {
  return f.discount && !f.mode && !f.preferences.includes('discount') ? { ...f, mode: 'sale' } : f
}

export function validateFilters(f) {
  const problem = validateQuantities(f)
  if (problem) return problem
  if (f.discount != null && (!Number.isFinite(f.discount) || f.discount < 0 || f.discount > 100))
    return '低于评估价的百分比须在 0–100% 之间。'
  if (f.minYear && f.maxYear && f.minYear > f.maxYear) return '建造年份的起始年不能晚于结束年。'
  if ([f.minYear, f.maxYear].some((y) => y != null && y !== 0 && !validYear(y)))
    return '请填写有效的四位建造年份。'
  if (f.mode === 'rent' && f.discount) return '月租不能和评估总额比较，请移除估值条件。'
  if (f.assessmentYear && !f.discount) return '请同时设置低于评估价的百分比。'
  if (f.assessmentYear != null && f.assessmentYear !== 0 && !validAssessmentYear(f.assessmentYear))
    return '请填写四位评估年份。'
  return ''
}

// The comparison is always list price versus assessed value, with the latter as denominator.
function isDiscountRequest(clause) {
  if (!/低|便宜|折扣|\b(?:below|under|lower than|discount|off)\b/.test(clause)) return false
  const reversed =
    /(?:评估价?|估值|估价)[^%]*?(?:挂牌价|房价|售价|叫价|标价)|(?:below|under|lower than) (?:the )?(?:list(?:ing)?|asking|sale) price/
  const ratio = /%\s*of\b|(?:评估价?|估值|估价|assessment|assessed value)\s*的\s*[\d.]/
  const range = /\d\s*%?\s*(?:到|至|-|–|~|to\b)\s*\d|%.*%/
  const otherOperator =
    /不低于|没有低|未低|高于|超过评估|不超过|至多|最多|%\s*(?:以内|以下)|[小少]于|上限|\b(?:above|at most|up to|less than|within|over|not)\b/
  return ![reversed, ratio, range, otherOperator].some((pattern) => pattern.test(clause))
}

export function readSearch(text, current = emptyFilters(), scope = 'auto') {
  // Keep Chinese list separators distinct from CAD thousands separators.
  const raw = normalize(clean(text).replace(/，/g, ';')).replace(/[ \t]+|(?<=[a-z])-(?=[a-z])/g, ' ')
  if (resetPattern.test(raw.replace(/[。.!！]+$/, '')))
    return { filters: emptyFilters(), fresh: true, warnings: [], reset: true }
  const previous = { ...emptyFilters(), ...current }
  if (
    scope !== 'new' &&
    !refinement.test(raw) &&
    !addPattern.test(raw) &&
    /为什么|为啥|怎么才|怎么只有|只有.{0,10}套|其他的?房|其它的?房|还有别的|还有更多|还有吗|还有其他|还有几套|还剩几套|其[他它]的?呢|筛掉|排除原因|筛选明细|结果解释|\b(?:why|what about the (?:rest|others)|any (?:more|others)|how many (?:results|matches|listings|homes|houses|condos)|explain (?:the )?results)\b/i.test(
      raw,
    )
  )
    return { filters: previous, explain: true, warnings: [] }
  const rent =
    /出租|租房|租金|月租|求租|整租|租\s*(?:一套|[$\d])|每月|\/月|\/mo(?:nth)?\b|\b(?:rent|rentals?|lease|per month)\b/i.test(
      raw,
    )
  const year = parseYear(raw, {
    rent,
    previousRental: current.mode === 'rent' && !startsFresh(raw, scope),
  })
  const fresh = startsFresh(year.rest, scope)
  const warnings = [...year.warnings]
  const base = fresh ? emptyFilters() : previous
  const input = year.rest
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
    .replace(/東/g, '东')
    .replace(/萬/g, '万')
    .replace(/衛/g, '卫')
    .replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b(?=[ -]+(?:bed|bath|br\b|ba\b|to\b|and\b|or\b))/g,
      (word) => 'zero one two three four five six seven eight nine ten'.split(' ').indexOf(word),
    )
    .replace(
      /([零〇一二两三四五六七八九十百千]+)点([零〇一二三四五六七八九])/g,
      (_, a, b) => chineseNumber(a) + '.' + chineseNumber(b),
    )
    .replace(
      /[零〇一二两三四五六七八九十百千]+(?=\s*(?:个?半?[房床卧室卫浴]|[万尺呎平]|英[尺呎]|sq|[到至~–—-]\s*[零〇一二两三四五六七八九十百千\d.]+\s*(?:个?半?[房床卧室卫浴]|[万尺呎平]|sq)))/g,
      chineseNumber,
    )
    .replace(/(\d+)\s*(?:个?半个?(?:卫(?:生间|浴)?|浴室?)|个?(?:卫(?:生间|浴)?|浴室?)半)/g, '$1.5卫')
    .replace(
      /\b(?:no|not) (?:(?:more|higher|larger|greater) than|over|above)\b|\bnot (?:to )?exceed(?:ing)?/g,
      'up to',
    )
    .replace(/\b(?:no|not) (?:(?:less|fewer|lower|smaller) than|under|below)\b/g, 'at least')
    .replace(/不[能要得应可](超(?:过)?|低于|少于|高于|大于|小于|多于)/g, '不$1')
    .replace(
      /(?<=\S)\s*(?=(?:空调|冷气|海景|朝向|学区|预算|价格|方向|房型|地区|区域|城市)\s*(?:不限|不要求|无所谓|不变))/g,
      ',',
    )
    .replace(
      /((?:月租|租金|每月|预算|价格)\s*(?:不超过|不高于|不低于|以内|最多|至少|改成|改为|是|为)?\s*)([零一二两三四五六七八九十百千]+)(?=\s*(?:加?元|刀|$|[,;。!?\n]))/g,
      (_, prefix, n) => prefix + chineseNumber(n),
    )
    .replace(/百分之([零一二两三四五六七八九十百]+)/g, (_, n) => chineseNumber(n) + '%')
    .replace(/百分之(\d+(?:\.\d+)?)/g, '$1%')
    .replace(/\b(?:don['’]t|do not)(?: want| need| require)?\b/gi, 'without')
    .replace(
      /(?<!不)但(?:是)?|\bbut\b|(?<=\b(?:optional|required|needed)) and\b|\band (?=optional\b)/g,
      ',',
    )
    .replace(
      /(?<=\S)\s*(?=(?:最好|偏好|必须[有带]|一定要有|不需要|无需|不用|不要(?!求|了)|不想要|不考虑|去掉|取消|移除|排除|加上|加入)\s*[^\s,;。!?]|\b(?:without|preferably|remove|exclude|ideally|must have|no|add|include)\s)/gi,
      ',',
    )
  const sale = /在售|出售|买房|买一套|购买|\b(?:sale|buy|purchase)\b/i.test(input)
  const mode = rent ? 'rent' : sale ? 'sale' : ''
  const result = { ...withMode(base, mode || base.mode), ...year.patch }
  if (rent && sale) warnings.push('买卖和出租请分两次搜索。')
  const quantities = parseQuantities(input, result)
  const normalized = quantities.rest
  Object.assign(result, quantities.patch)
  warnings.push(...quantities.warnings)
  const ignored = new Set()
  const unsupported = [
    [/停车|车位|车库|\b(?:garage|parking)\b/i, '车位'],
    [/宠物|\bpets?\b/i, '宠物规定'],
    [/管理费|物业费|\bstrata fees?\b/i, '管理费'],
    [
      /平方|[呎尺]|平米|\d\s*平|\b(?:sq\.?\s*(?:ft|m)|square (?:feet|meters?|metres?)|ft2|m2|sqm)\b|\dm2\b/i,
      '面积（请用室内平方英尺）',
    ],
    [/开间|单间|零房|\bstudios?\b/i, '零卧室或开间'],
    [
      /楼层|一楼|底楼|底层|首层|顶楼|高层|低层|\d+\s*[楼层]|\b(?:ground|main|first|top|\d+(?:th|st|nd|rd))\s+(?:floor|level)\b/i,
      '楼层或楼层布局',
    ],
    [/书房|\bdens?\b|\d+\s*厅|[一二两三]厅/i, '书房或厅数'],
    [/热泵|地热|\b(?:heat pumps?|geothermal)\b/i, '指定设备（可改为筛户内制冷）'],
    [
      /不(?:能|要|可|得)?(?:朝向?|面向|向)\s*[东西南北]|[东西南北]向?不要|坐\s*[东西南北]+\s*朝/i,
      '排除朝向或坐向（请直接填写需要的客厅或后院朝向）',
    ],
    [/泳池|洗衣机|烘干机|露台|储物间|\b(?:pool|laundry|washer|dryer|patio|locker)\b/i, '配套设施'],
    [
      /通勤|车程|地铁|步行|高速|墓地|铁路|火车|高压线|靠近|分钟|公里|距离|远离|\d+\s*(?:米|km\b|m\b|met(?:re|er)s?\b)|\b(?:commute|minutes?|skytrain)\b/i,
      '距离或通勤',
    ],
    [/翻新|装修|\brenovat/i, '翻新年份或装修'],
    [/房龄|楼龄|屋龄|\byears? old\b/i, '房龄（可改用建造年份）'],
    [/大门|正门|入户门|阳台朝|\b(?:front door|balcony facing)\b/i, '大门或阳台朝向'],
    [/风水|路冲|坡度|三角形/, '风水或地形'],
    [/地块|占地|地皮|地大|土地面积|\b(?:lot|land size|land area|acres?)\b/i, '地块面积'],
  ]
  for (const [pattern, name] of unsupported) if (pattern.test(normalized)) ignored.add(name)
  if (/\bavoid\b|避免|避开/.test(normalized)) ignored.add('指定排除项')
  if (/[二两2]选[一1]|任选其一|至少满足(?:其中)?一[项个]/.test(normalized)) ignored.add('特征二选一')
  if (
    /(?:不能|不可|不得|排除|不要是|不要有|不是|非|不带|不含)(?:有|是|带|为)?(?:法拍|朝|空调|海景|码头|公寓|独立屋|联排)|(?:不要|不想要|无)法拍|\b(?:must not|no foreclosures?|not a foreclosure|exclude (?:foreclosures?|ac|a\/c|ocean views?)|without foreclosures?)\b/i.test(
      normalized,
    )
  )
    ignored.add('排除指定特征')
  const preferences = new Set(result.preferences)
  const locations = []
  const excluded = new Set()
  let addCities = false
  let directionSeen = false
  const typesSeen = new Set()
  const schoolsSeen = new Set()
  const discounts = new Set()
  let needsSchool = false
  for (let clause of normalized
    .split(/[,。;!?？\n]+/)
    .map(clean)
    .filter(Boolean)) {
    if (/^(?:预算|价格|学区|方向|朝向|地区|房型|空调|其他|其它|其余).{0,6}不变$/.test(clause)) continue
    const keep = /不变|保持|照旧|unchanged|keep (?:the )?same/i.test(clause)
    const remove = removePattern.test(clause.replace(/\bnot (?:required|needed)\b/g, ''))
    const add = addPattern.test(clause)
    const prefer = preferPattern.test(clause)
    function setSpecial(key, value) {
      result[key] = value
      if (prefer && value && (!Array.isArray(value) || value.length)) preferences.add(key)
      else if (!value || requirePattern.test(clause) || (Array.isArray(value) && !value.length))
        preferences.delete(key)
    }
    const school = schoolName(clause)
    if ((clause.match(/\b(?:secondary|elementary)\b/g) || []).length > 1)
      warnings.push('一次只能指定一所学校。')
    clause = clause.replace(/塞米亚姆|塞米亚穆/g, ' ')
    if (school || /学区|catchment/i.test(clause)) {
      if (remove && !keep) setSpecial('school', '')
      else if (school) {
        schoolsSeen.add(school)
        setSpecial('school', school)
      }
      if (school) clause = clause.replace(school.toLowerCase(), ' ')
      else if (!remove && !keep) needsSchool = true
    }
    clause = clause.replace(cityPattern, (alias) => {
      const city = cityNames.get(alias.toLowerCase())
      if (remove && !keep) excluded.add(city)
      else {
        locations.push(city)
        addCities ||= add
      }
      return ' '
    })
    if (remove && /地区|区域|城市|\b(?:cities|city|areas?)\b/i.test(clause) && !keep && !excluded.size)
      result.cities = []
    for (const [type, pattern] of propertyTypes) {
      if (!pattern.test(clause)) continue
      if (!remove) typesSeen.add(type)
      if (remove && /不要|排除|不考虑|\b(?:no|not|without|exclude)\b/.test(clause))
        ignored.add('排除指定房型')
      if (remove && result.type !== type) continue
      result.type = remove ? '' : type
    }
    if (remove && /房型|物业类型|property type/i.test(clause)) result.type = ''
    const found = parseDirections(
      clause
        .replace(/(?:大门|正门|入户门|阳台)朝向?[东西南北]+/g, '')
        .replace(/[’']s\b|\b(?:r|s)-\d+|东西(?!向|面|朝)/gi, ''),
    )
    if (found.length && !(keep && /朝向|方向/.test(clause))) {
      if (
        remove &&
        /不要|不想要|不考虑|排除|exclude|without|not|no/i.test(clause) &&
        !result.directions.some((d) => !found.includes(d))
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
      if (
        /(?:或者?|\bor)\s*(?:有|带|a |an )?$/.test(before) &&
        Object.values(featurePatterns).some((p) => p.test(before))
      )
        ignored.add('特征二选一')
      if (/^\s*(?:不变|保持|照旧|unchanged)/.test(after)) continue
      const negated =
        removePattern.test(before.split(/但|而是|\bbut\b/).at(-1)) ||
        /(?:没有|无|不带|不含|不要有)\s*$/.test(before) ||
        /^\s*(?:不限|无所谓|不要求|可不要|也?不要|也?不需要|也?不用|取消|不做要求|(?:is )?not (?:required|needed))/.test(
          after,
        )
      setSpecial(key, !negated)
    }
    const zone = clause.match(
      /(?:分区|区划|zoning|zoned|zone)\s*(?:是|为|为?[:=]|is|of)?\s*([a-z]{1,4}[- ]?\d+(?:-[a-z\d]+)?[a-z]?)\b|\b((?:r[smta]?|cd|c|m)-?\d+[a-z]?)\b/i,
    )
    if (zone) setSpecial('zone', remove ? '' : (zone[1] || zone[2]).toUpperCase().replace(/ /g, ''))
    else if (remove && /分区|zoning|zone/i.test(clause)) setSpecial('zone', '')
    const unknown = unknownRequirement(clause)
    if (unknown && !ignored.size) ignored.add('「' + unknown.slice(0, 40) + '」')
    if (/评估|估值|估价|assessment|assessed/i.test(clause)) {
      const year = clause.match(/\b((?:19|20)\d{2})\b/)
      const discount = clause.match(/(-?(?:\d+(?:\.\d+)?|\.\d+))\s*%/)
      if (year) result.assessmentYear = Number(year[1])
      if (
        remove &&
        !keep &&
        (!discount || /取消|移除|去掉|不用|不需要|\b(?:remove|drop|clear)\b/.test(clause))
      ) {
        if (!/(?:评估|估值|估价)年份|assessment year/.test(clause)) setSpecial('discount', 0)
        result.assessmentYear = 0
      } else if (discount) {
        const rate = Number(discount[1])
        discounts.add(rate)
        if (rate <= 0 || rate > 100 || !isDiscountRequest(clause) || discounts.size > 1)
          warnings.push('只支持一个「至少低于评估价」的百分比，须大于零且不超过 100%。')
        else setSpecial('discount', rate)
      } else if (
        !keep &&
        ((!result.discount && !year) || /高于|低|超过|便宜|\b(?:above|below|over|under)\b/.test(clause))
      ) {
        warnings.push('请注明低于评估价的百分比，例如 15%。')
      }
    } else if (clause.includes('%')) {
      ignored.add('未注明评估价的百分比')
    }
  }
  if (locations.length) result.cities = unique([...(addCities ? result.cities : []), ...locations])
  if (excluded.size) {
    result.cities = result.cities.filter((city) => !excluded.has(city))
    if (
      !result.cities.length &&
      /不要|不想要|不考虑|排除|\b(?:no|not|without|exclude)\b/.test(normalized)
    )
      ignored.add('排除指定地区（请改用需要保留的地区）')
  }
  if (needsSchool && !schoolsSeen.size) ignored.add('学区名（可在筛选里手填）')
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
        (result.development ||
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
  return { filters: warnings.length ? previous : withAssessmentScope(result), fresh, warnings }
}

export function parseChat(text, current, scope) {
  return readSearch(text, current, scope).filters
}
