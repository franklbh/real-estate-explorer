import { activeKeys, countsOf, money, names, types } from './model.js'

const reasons = {
  cities: '地区不符',
  type: '房型不符',
  mode: '买租不符',
  status: '挂牌已失效',
  minPrice: '低于预算下限',
  maxPrice: '超预算',
  yearBuilt: '建造年份不符',
  beds: '卧室数不符',
  baths: '卫浴数不符',
  sqft: '室内面积不符',
}
const scopeKeys = ['cities', 'type', 'mode', 'status']

function addGroup(groups, key, label, row) {
  if (!groups.has(key)) groups.set(key, { key, label, items: new Set() })
  groups.get(key).items.add(row)
}
const entries = (groups) =>
  [...groups.values()]
    .map((group) => ({ ...group, count: group.items.size }))
    .sort((a, b) => b.count - a.count)

export function report(rows, filters, isDemo) {
  const stats = countsOf(rows)
  const excluded = new Map(),
    pending = new Map()
  let inScope = 0
  for (const row of rows) {
    if (row.checks.every((c) => !scopeKeys.includes(c.key) || c.status === 'yes')) inScope++
    // An excluded listing counts only once. Review tasks can overlap.
    if (row.group === 'no') {
      const failed = row.checks.find((c) => c.status === 'no' && !filters.preferences.includes(c.key))
      if (failed)
        addGroup(
          excluded,
          failed.key,
          reasons[failed.key] || (names[failed.key] || failed.label) + '不符',
          row,
        )
    } else if (row.group === 'review') {
      for (const c of row.checks) {
        if (!['unknown', 'conflict'].includes(c.status) || filters.preferences.includes(c.key)) continue
        if (c.key === 'maxPrice' || c.key === 'minPrice') addGroup(pending, 'price', '挂牌价', row)
        else addGroup(pending, c.key, c.key === 'school' ? names.school : c.label, row)
      }
    }
  }
  const scope = [
    filters.cities.join(' / '),
    { sale: '在售', rent: '出租' }[filters.mode],
    types[filters.type],
  ]
    .filter(Boolean)
    .join(' ')
  const basis =
    (isDemo ? '示例' : '本批') +
    '共 ' +
    rows.length +
    ' 套' +
    (scope ? '，其中 ' + inScope + ' 套的挂牌资料符合 ' + scope : '') +
    '。'
  const counts = !activeKeys(filters).length
    ? '未设置筛选条件，当前有 ' + stats.all + ' 套候选。'
    : stats.all +
      ' 套候选，' +
      stats.match +
      ' 套已符合，' +
      stats.review +
      ' 套待核实。' +
      (stats.unknown ? '另有 ' + stats.unknown + ' 套暂无资料。' : '')
  const reasonsList = entries(excluded)
  const review = entries(pending)
  const parts = [basis, counts]
  if (review.length)
    parts.push('需核实' + review.map((r) => r.label + ' ' + r.count + ' 套').join('、') + '。')
  const out = reasonsList.filter((item) => !scopeKeys.includes(item.key))
  const primary = out.length ? out : reasonsList
  if (primary.length) {
    const failures = primary.slice(0, 3).map((r) => r.count + ' 套' + r.label)
    parts.push('按首个不符条件统计，' + failures.join('，') + (primary.length > 3 ? '等。' : '。'))
  }
  const over = excluded.get('maxPrice')
  if (over) {
    const sorted = [...over.items].sort((a, b) => a.price - b.price)
    for (const r of sorted.slice(0, 2))
      parts.push((r.address || r.id) + ' 超出 ' + money(r.price - filters.maxPrice) + '。')
    if (sorted.length > 2) parts.push('另有 ' + (sorted.length - 2) + ' 套超预算。')
  }
  return { stats, basis, counts, reasons: reasonsList, review, explanation: parts.join('\n') }
}
