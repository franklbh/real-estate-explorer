// Chrome serializes this function into an isolated world. Keep it self-contained.
export function readVisibleResults(columns) {
  if (location.protocol !== 'https:' || !/(^|\.)paragonrels\.com$/.test(location.hostname)) return null
  const visible = (node) =>
    !node.closest('[hidden], [aria-hidden="true"]') &&
    node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  const group = 'table, [role="grid"], [role="table"]'
  const row = 'tr, [role="row"]'
  const cell = 'th, td, [role="cell"], [role="gridcell"], [role="columnheader"]'
  function content(node) {
    if (!visible(node)) return ''
    // innerText includes aria-hidden and transparent descendants. Never copy those or nested tables.
    const visibleText = (element) =>
      Array.from(element.childNodes, (child) => {
        if (child.nodeType === Node.TEXT_NODE) return child.data
        if (child.nodeType !== Node.ELEMENT_NODE || child.matches(group) || !visible(child)) return ''
        if (child.tagName === 'BR') return ' '
        const text = visibleText(child)
        return getComputedStyle(child).display === 'block' ? ' ' + text + ' ' : text
      }).join('')
    return visibleText(node)
      .trim()
      .replace(/[ \t\r\n]+/g, ' ')
  }
  const normalize = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '')
  const spans = (td) =>
    td.colSpan > 1 ||
    td.rowSpan === 0 ||
    td.rowSpan > 1 ||
    Number(td.getAttribute('aria-colspan')) > 1 ||
    Number(td.getAttribute('aria-rowspan')) > 1
  const index = (tr, td, i) => {
    const start = tr.getAttribute('aria-colindex')
    const position = Number(start ?? 1) + i
    const explicit = Number(td.getAttribute('aria-colindex') ?? position)
    return start === null || explicit === position ? explicit : NaN
  }
  const misaligned = '结果表含有合并或错位的单元格，请改用 CSV。'
  const quote = (value) => '"' + value.replaceAll('"', '""') + '"'
  const tables = []

  const fieldName = (text) => {
    const key = normalize(text)
    return Object.hasOwn(columns, key) ? columns[key] : null
  }
  const heading = (td) => fieldName(content(td))
  const isResult = (keys) => keys.includes('id') && keys.some((key) => key && key !== 'id')
  const cellsOf = (tr) => Array.from(tr.querySelectorAll(cell)).filter((td) => td.closest(row) === tr)

  function collect(header, cells, keys, rows, split = false) {
    const indices = cells.map((td, i) => index(header, td, i))
    if (
      cells.some(spans) ||
      indices.some((n) => !Number.isSafeInteger(n) || n < 1) ||
      new Set(indices).size !== cells.length
    )
      return misaligned
    // jqGrid pairs separate tables by column ID. Check even hidden and ignored columns.
    const ids = split && cells.map((th) => th.id)
    if (
      split &&
      (cells.some((th) => !th.matches('th[role="columnheader"]') || !th.id) ||
        new Set(ids).size !== ids.length)
    )
      return misaligned
    const records = []
    for (const tr of rows) {
      if (!visible(tr)) continue
      if (split && !tr.matches('[role="row"]')) return misaligned
      const values = split ? Array.from(tr.cells) : cellsOf(tr)
      if (!split && !values.length) continue
      if (
        values.length !== keys.length ||
        values.some(
          (td, i) =>
            spans(td) ||
            index(tr, td, i) !== indices[i] ||
            (split &&
              (!td.matches('td[role="gridcell"]') || td.getAttribute('aria-describedby') !== ids[i])),
        )
      )
        return misaligned
      const fields = values.filter((_, i) => keys[i]).map(content)
      // A second header can move ML # into a previously ignored column.
      if (
        !split &&
        (values.some((td) => td.matches('th[scope="col"], [role="columnheader"]')) ||
          values.every((td) => td.matches('th')) ||
          (fields.some(fieldName) && values.some((td) => heading(td) === 'id')))
      ) {
        if (values.some((td, i) => heading(td) !== keys[i])) return misaligned
        continue
      }
      records.push(fields.map(quote).join('\t'))
    }
    if (records.length)
      tables.push({
        text: [keys.filter(Boolean).join('\t'), ...records].join('\n'),
        count: records.length,
      })
  }

  function inspect(doc) {
    for (const grid of doc.querySelectorAll('.ui-jqgrid')) {
      if (!visible(grid)) continue
      const owned = (selector) =>
        Array.from(grid.querySelectorAll(selector)).filter(
          (el) => el.closest('.ui-jqgrid') === grid && visible(el),
        )
      const heads = owned('table.ui-jqgrid-htable tr.ui-jqgrid-labels')
      for (const header of heads) {
        const cells = Array.from(header.cells)
        const keys = cells.map(heading)
        if (!isResult(keys)) continue
        const bodies = owned('table.ui-jqgrid-btable')
        if (heads.length !== 1 || bodies.length !== 1) return misaligned
        // Exclude sizing, summary and nested detail rows.
        const rows = Array.from(bodies[0].rows).filter((tr) => tr.matches('tr.jqgrow'))
        const error = collect(header, cells, keys, rows, true)
        if (error) return error
      }
    }
    for (const table of doc.querySelectorAll(group)) {
      if (!visible(table) || table.closest('.ui-jqgrid')) continue
      const rows = Array.from(table.querySelectorAll(row)).filter((tr) => tr.closest(group) === table)
      let firstRow = true
      for (const [i, tr] of rows.entries()) {
        if (!visible(tr)) continue
        // Inspect a first-row heading or explicit headers, never arbitrary body rows.
        if (!firstRow && !tr.querySelector('th, [role="columnheader"]')) continue
        const cells = cellsOf(tr)
        if (!cells.length) continue
        firstRow = false
        const keys = cells.map(heading)
        if (!isResult(keys)) continue
        const error = collect(tr, cells, keys, rows.slice(i + 1))
        if (error) return error
        break
      }
    }
    for (const frame of doc.querySelectorAll('iframe')) {
      // contentDocument is null for cross-origin frames.
      if (
        visible(frame) &&
        frame.contentDocument &&
        frame.contentWindow.location.origin === location.origin
      ) {
        const error = inspect(frame.contentDocument)
        if (error) return error
      }
    }
  }

  const error = inspect(document)
  if (error) return { error }
  if (tables.length > 1) return { error: '找到多个结果表，请只保留一个可见表格，或手动导入。' }
  if (!tables.length)
    return { error: '未识别到带 ML # 的结果表。请在网页中导入 CSV 或粘贴带表头的表格。' }
  return tables[0]
}
