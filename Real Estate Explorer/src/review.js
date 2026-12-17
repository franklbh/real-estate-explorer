import { mediaSummary, special } from './model.js'
import { captionChecks } from './engine.js'

// Use the scoring result. Availability affects the order of work, never the verdict.
export function reviewQueue(rows) {
  const items = []
  const counts = new Map()
  const shortcuts = new Set()
  const tag = (tags, name) => {
    tags.push(name)
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  for (const row of rows) {
    if (!row.needs.length) continue
    const tags = []
    const tasks = row.needs.map((c) => special[c.key] || c.label)
    const direction = row.needs.some((c) => c.key === 'directions')
    const plan = direction && row.type !== 'house' && (row.planUrl || row.planCount > 0)
    const conflict = row.needs.some(
      (c) => c.status === 'conflict' || (c.key === 'school' && row.schoolPinConflict),
    )
    const lead = plan || conflict || row.needs.some((c) => c.hasLead)
    if (tasks.length === 1) {
      tag(tags, '只差一项')
      const name = '只差' + tasks[0]
      tag(tags, name)
      shortcuts.add(name)
    }
    if (plan) tag(tags, '有图纸或链接')
    if (conflict) tag(tags, '来源冲突')
    if (row.group === 'unknown') tag(tags, '暂无资料')
    for (const task of tasks) tag(tags, task)
    const media = direction || row.needs.some((c) => captionChecks.includes(c.key))
    const summary = row.needs.map((c) =>
      c.hasLead || c.status === 'conflict' || c.key === 'directions' || c.key === 'school'
        ? c.detail
        : '',
    )
    items.push({
      row,
      tags,
      label: conflict
        ? '来源冲突'
        : plan
          ? '有图纸线索'
          : lead
            ? '有线索'
            : row.group === 'unknown'
              ? '暂无资料'
              : '待核实',
      detail: [tasks.join('、'), media && mediaSummary(row), ...summary].filter(Boolean).join(' · '),
      rank: (tasks.length === 1 ? 0 : 2) + (lead ? 0 : 1),
    })
  }
  items.sort((a, b) => a.rank - b.rank || b.row.confirmed - a.row.confirmed)
  return { items, counts, shortcuts: [...shortcuts] }
}
