import { emptyFilters, evaluate, assessGap } from './engine.js'
import { scenarios } from './demo.js'

export const types = { condo: 'Condo', house: '独立屋', townhouse: 'Townhouse' }
export const dirs = {
  N: '北',
  NE: '东北',
  E: '东',
  SE: '东南',
  S: '南',
  SW: '西南',
  W: '西',
  NW: '西北',
}
export const special = {
  directions: '朝向',
  ac: '户内 A/C',
  school: '学区',
  discount: '低于评估价',
  ocean: '海景',
  foreclosure: '法拍房',
  dock: '私人码头',
  zone: 'Zoning',
  development: '开发潜力',
}
export const names = {
  mode: '交易',
  cities: '地区',
  type: '房型',
  minPrice: '预算下限',
  maxPrice: '预算上限',
  minYear: '最早建成',
  maxYear: '最晚建成',
  beds: '卧室',
  baths: '卫浴',
  ...special,
}
export const groups = {
  all: '全部候选',
  match: '已符合',
  review: '待核实',
  unknown: '暂无资料',
  no: '不符合',
}
export const money = (n) => (n > 0 ? '$' + n.toLocaleString('en-CA') : '价格待查')
export const present = (x) => (Array.isArray(x) ? x.length > 0 : !!x)
export const activeKeys = (f) => Object.keys(names).filter((k) => present(f[k]))
export function label(k, f) {
  const v = f[k]
  switch (k) {
    case 'cities':
      return v.join(' / ')
    case 'type':
      return types[v]
    case 'mode':
      return v === 'rent' ? '出租' : '在售'
    case 'beds':
      return v + '+ 房'
    case 'baths':
      return v + '+ 卫'
    case 'minPrice':
    case 'maxPrice':
      return (k === 'minPrice' ? '≥ ' : '≤ ') + money(v) + (f.mode === 'rent' ? ' / 月' : '')
    case 'minYear':
    case 'maxYear':
      return (k === 'minYear' ? '≥ ' : '≤ ') + v + ' 年'
    case 'directions':
      return (
        (f.type === 'house' ? '后院' : f.type === 'condo' ? '客厅' : '') +
        '朝' +
        v.map((d) => dirs[d]).join(' / ')
      )
    case 'discount':
      return (f.assessmentYear ? f.assessmentYear + ' ' : '') + '低于评估价 ≥ ' + v + '%'
    case 'zone':
      return 'Zoning · ' + v
    case 'school':
      return v
    default:
      return names[k]
  }
}
export const flip = (list, v) => (list.includes(v) ? list.filter((i) => i !== v) : [...list, v])
export const toggle = (f, k, v) => ({
  ...f,
  [k]: v,
  ...(!present(v) ? { preferences: f.preferences.filter((x) => x !== k) } : {}),
  ...(k === 'discount' && !v ? { assessmentYear: 0 } : {}),
})
export const initial = (scenario = 0) => ({
  batch: null,
  filters: scenario === null ? emptyFilters() : { ...emptyFilters(), ...scenarios[scenario][2] },
  chat: scenario === null ? [] : [{ text: scenarios[scenario][1], kind: 'new' }],
  history: [],
  picks: [],
  facts: {},
  manual: {},
  previous: null,
})
export const identity = (r) => JSON.stringify([r.id.toUpperCase(), r.address || '', r.unit || ''])
export const decision = (key, f) =>
  JSON.stringify([
    key,
    Array.isArray(f[key]) ? [...f[key]].sort() : f[key],
    key === 'discount' ? f.assessmentYear : null,
  ])
export function scoreRow(raw, s, geo) {
  const uid = identity(raw),
    facts = s.facts[uid] || {}
  const item = { ...raw, ...facts }
  const hints =
    geo && Number.isFinite(item.lat) && Number.isFinite(item.lng)
      ? geo.lookup(item.lat, item.lng)
      : item.lat == null && item.lng == null
        ? (geo?.lookupAddress?.(item.address, item.city) ?? {})
        : {}
  const override = {},
    f = s.filters
  for (const key in special) {
    const val = s.manual[uid]?.[decision(key, f)]
    if (val) override[key] = val
  }
  const merged = { ...item, ...hints }
  const result = evaluate(merged, f, override)
  const priority = result.checks.filter(
    (c) => c.status === 'yes' && f.preferences.includes(c.key),
  ).length
  return { ...merged, uid, override, priority, gap: assessGap(item, f.assessmentYear), ...result }
}
export const countsOf = (rows) => {
  const stats = { match: 0, review: 0, unknown: 0, no: 0 }
  for (const r of rows) stats[r.group]++
  stats.all = stats.match + stats.review
  return stats
}
export function sorted(rows, sort) {
  const order = { match: 0, review: 1, unknown: 2, no: 3 }
  return [...rows].sort((a, b) => {
    if (sort === 'up') return (a.price || Infinity) - (b.price || Infinity)
    if (sort === 'down') return (b.price || 0) - (a.price || 0)
    if (sort === 'gap') return (b.gap ?? -Infinity) - (a.gap ?? -Infinity)
    return order[a.group] - order[b.group] || b.priority - a.priority
  })
}
export const isCandidate = (r) => r.group === 'match' || r.group === 'review'
export function moves(oldRows, newRows) {
  const before = new Map(oldRows.map((r) => [r.uid, r.group]))
  const after = new Map(newRows.map((r) => [r.uid, r.group]))
  const current = newRows.filter(isCandidate)
  const previous = oldRows.filter(isCandidate)
  return {
    added: current.filter((r) => !['match', 'review'].includes(before.get(r.uid))),
    removed: previous.filter((r) => !['match', 'review'].includes(after.get(r.uid))),
    changed: current.filter(
      (r) => ['match', 'review'].includes(before.get(r.uid)) && before.get(r.uid) !== r.group,
    ),
  }
}
export function sheet(rows) {
  const safe = (value) => {
    const s = String(value ?? '')
    const plain = typeof value === 'string' && /^[\s]*[=+@-]/.test(s) ? "'" + s : s
    return '"' + plain.replaceAll('"', '""') + '"'
  }
  return (
    '\uFEFF' +
    [
      ['ML #', 'Address', 'City', 'List Price', 'Year Built', 'Match Group', 'Checks', 'Notes'],
      ...rows.map((r) => [
        r.id,
        r.address,
        r.city,
        r.price,
        r.yearBuilt || '',
        groups[r.group],
        r.checks.map((c) => c.label + ' [' + c.status + '] ' + c.detail).join(' | '),
        r.note,
      ]),
    ]
      .map((row) => row.map(safe).join(','))
      .join('\r\n')
  )
}
export function download(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
export const csvHeader =
  'id,pid,address,city,type,mode,status,price,beds,baths,sqft,yearBuilt,exposure,rear,planDirection,remarks,features,view,ac,ocean,foreclosure,dock,school,schoolYear,assessed,assessmentYear,zone,development,lat,lng,planUrl,lotSqft,ftna,yardDirection,multiParcel,assessmentMatched'
