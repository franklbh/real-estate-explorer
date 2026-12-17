import Papa from 'papaparse'
import { dollars } from './assessment.js'
import {
  emptyFilters,
  evaluate,
  directions as dirs,
  withMode,
  captionChecks,
  textChecks,
} from './engine.js'
import { scenarios } from './demo.js'

export const types = { condo: 'Condo', house: '独立屋', townhouse: 'Townhouse' }
export { dirs }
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
  beds: '最少卧室',
  maxBeds: '最多卧室',
  baths: '最少卫浴',
  maxBaths: '最多卫浴',
  minSqft: '最小面积',
  maxSqft: '最大面积',
  ...special,
}
export const groups = {
  all: '全部候选',
  match: '已符合',
  review: '待核实',
  unknown: '暂无资料',
  no: '不符合',
}
export const money = (n) => (n > 0 ? dollars(n) : '价格待查')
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
    case 'maxBeds':
      return (k === 'beds' ? '≥ ' : '≤ ') + v + ' 房'
    case 'baths':
    case 'maxBaths':
      return (k === 'baths' ? '≥ ' : '≤ ') + v + ' 卫'
    case 'minSqft':
    case 'maxSqft':
      return (k === 'minSqft' ? '≥ ' : '≤ ') + v.toLocaleString('en-CA') + ' ft²'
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
export const toggle = (f, k, v) =>
  k === 'mode'
    ? withMode(f, v)
    : {
        ...f,
        [k]: v,
        ...(!present(v) ? { preferences: f.preferences.filter((x) => x !== k) } : {}),
        ...(k === 'discount' && !v ? { assessmentYear: 0 } : {}),
      }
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
// A change of property context can invalidate a decision, e.g. a condo's
// living room and a detached home's rear yard have different meanings.
const dependsOn = {
  type: ['directions', 'development'],
  mode: ['directions'],
  city: ['zone', 'school', 'development'],
  exposure: ['directions'],
  planHasNorth: ['directions'],
  planMatched: ['directions'],
  view: ['ocean'],
  photoCaption: captionChecks,
  remarks: textChecks,
  features: textChecks,
  rear: ['directions'],
  yardDirection: ['directions'],
  planDirection: ['directions'],
  schoolYear: ['school'],
  lat: ['school', 'zone', 'development'],
  lng: ['school', 'zone', 'development'],
  zone: ['zone', 'development'],
  lotSqft: ['development'],
  ftna: ['development'],
}
export function retainedDecisions(decisions, changed) {
  const invalid = new Set(changed.flatMap((key) => dependsOn[key] || [key]))
  return Object.fromEntries(
    Object.entries(decisions || {}).filter(([key]) => !invalid.has(JSON.parse(key)[0])),
  )
}

export function appendDecisions(state, batch) {
  const manual = { ...state.manual }
  // appendBatch preserves original order and shares unchanged records.
  state.batch.listings.forEach((raw, i) => {
    const next = batch.listings[i]
    if (raw === next) return
    const uid = identity(raw)
    if (!manual[uid]) return
    const changed = Object.keys(next).filter(
      (key) => raw[key] !== next[key] && !Object.hasOwn(state.facts[uid] || {}, key),
    )
    manual[uid] = retainedDecisions(manual[uid], changed)
  })
  return manual
}

// Resolve the map once per listing, independent of the filters being compared.
export function prepareListing(raw, facts, geo) {
  const uid = identity(raw)
  const edits = facts[uid]
  const item = { ...raw, ...edits }
  // An old sale export can contain BB/AI codes already decoded as compass labels.
  if (raw.mode === 'sale' && item.mode !== 'sale' && !(item.type === 'house' && edits?.rear))
    item.recheckExposure = true
  // Older imports may carry hint columns. Only the local GIS owns map evidence.
  delete item.schoolHint
  delete item.elementaryHint
  delete item.schoolPinConflict
  delete item.zoneHint
  const hints =
    item.lat != null || item.lng != null
      ? geo?.lookup(item.lat, item.lng, item.city, item.address, item.unit)
      : geo?.lookupAddress?.(item.address, item.city, item.unit)
  return { ...item, ...hints, uid }
}

export function scorePrepared(item, f, manual) {
  const override = {}
  const decisions = manual[item.uid]
  if (decisions)
    for (const key in special) {
      if (key === 'discount') continue
      const val = decisions[decision(key, f)]
      if (val) override[key] = val
    }
  const result = evaluate(item, f, override)
  let priority = 0,
    confirmed = 0,
    leads = 0
  for (const check of result.checks) {
    if (f.preferences.includes(check.key)) {
      if (check.status === 'yes') priority++
    } else if (result.group === 'review' && Object.hasOwn(special, check.key)) {
      if (check.status === 'yes') confirmed++
      else if (check.hasLead) leads++
    }
  }
  return { ...item, override, priority, confirmed, leads, gap: result.comparison.gap, ...result }
}

export function scoreRow(raw, s, geo) {
  return scorePrepared(prepareListing(raw, s.facts, geo), s.filters, s.manual)
}

// The workspace updates records immutably. A note or manual decision on one
// listing must not trigger a new map lookup or rule check on every other one.
// Keep at most the two search rounds the workspace can compare, per raw record.
export function createBatchReader(geo) {
  const entries = new WeakMap()
  return (raw, { facts, manual, filters: active }, compare) => {
    let entry = entries.get(raw)
    if (!entry || entry.facts !== facts[entry.item.uid]) {
      const item = prepareListing(raw, facts, geo)
      entry = { item, facts: facts[item.uid] }
      entries.set(raw, entry)
    }
    const decisions = manual[entry.item.uid]
    if (entry.decisions !== decisions) {
      entry.decisions = decisions
      entry.current = entry.previous = undefined
    }
    const filters = compare || active
    if (entry.current?.filters === filters) return entry.current.row
    const next =
      entry.previous?.filters === filters
        ? entry.previous
        : { filters, row: scorePrepared(entry.item, filters, manual) }
    // A restored workspace reads the active round first. Filling the missing
    // comparison must not replace it before the next refinement.
    if (compare) entry.previous = next
    else {
      entry.previous = entry.current
      entry.current = next
    }
    return next.row
  }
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
    return (
      order[a.group] - order[b.group] ||
      b.priority - a.priority ||
      b.confirmed - a.confirmed ||
      b.leads - a.leads
    )
  })
}
export const isCandidate = (r) => r.group === 'match' || r.group === 'review'
export function moves(oldRows, newRows) {
  const previous = oldRows.filter(isCandidate)
  const current = newRows.filter(isCandidate)
  const before = new Map(previous.map((r) => [r.uid, r.group]))
  const after = new Set(current.map((r) => r.uid))
  return {
    added: current.filter((r) => !before.has(r.uid)),
    removed: previous.filter((r) => !after.has(r.uid)),
    changed: current.filter((r) => before.has(r.uid) && before.get(r.uid) !== r.group),
  }
}
export function mediaSummary(r) {
  return [
    r.planUrl && '图纸链接',
    r.planCount != null && '图纸 ' + r.planCount,
    r.docCount != null && '附件 ' + r.docCount,
    r.photoCount != null && '照片 ' + r.photoCount,
    r.photoCaption && '有公开照片说明',
  ]
    .filter(Boolean)
    .join(' · ')
}

function checkText(c) {
  const source = c.source && !c.detail.startsWith(c.source) ? c.source + ' · ' : ''
  return c.label + ' [' + c.status + '] ' + source + c.detail
}

export function sheet(rows) {
  return (
    '\uFEFF' +
    Papa.unparse(
      [
        [
          'ML #',
          'Unit',
          'Address',
          'City',
          'Type',
          'Mode',
          'Status',
          'List Price',
          'Year Built',
          'Beds',
          'Baths',
          'Sq Ft',
          'Actual Total',
          'Assessment Year',
          'Multi Parcel',
          'Assessment Matched',
          'Match Group',
          'Checks',
          'Review Items',
          'Media Availability',
          'Plan Evidence',
          'Notes',
        ],
        ...rows.map((r) => [
          r.id,
          r.unit,
          r.address,
          r.city,
          r.type,
          r.mode === null ? 'unknown' : r.mode,
          r.status,
          r.price,
          r.yearBuilt || '',
          r.beds,
          r.baths,
          r.sqft,
          r.assessed,
          r.assessmentYear,
          r.multiParcel,
          r.assessmentMatched,
          groups[r.group],
          r.checks.map(checkText).join(' | '),
          r.needs?.map((c) => c.label).join(' | '),
          mediaSummary(r),
          r.planEvidence,
          r.note,
        ]),
      ],
      { quotes: true, escapeFormulae: /^\s*[=+@-]|^[\t\r]/ },
    )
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
  'id,pid,unit,address,city,type,mode,status,price,beds,baths,sqft,yearBuilt,exposure,rear,planDirection,remarks,features,view,ac,ocean,foreclosure,dock,school,schoolYear,assessed,assessmentYear,zone,development,lat,lng,planUrl,lotSqft,ftna,yardDirection,multiParcel,assessmentMatched,planCount,docCount,photoCount,photoCaption'
