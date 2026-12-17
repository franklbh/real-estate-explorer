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
        return visibleText(child)
      }).join('')
    return visibleText(node)
      .trim()
      .replace(/[\t\r\n]+/g, ' ')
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
  const index = (td, i) => Number(td.getAttribute('aria-colindex') || i + 1)
  const misaligned = '结果表含有合并或错位的单元格，请改用 CSV。'
  const quote = (value) => '"' + value.replaceAll('"', '""') + '"'
  const tables = []

  function inspect(doc) {
    for (const table of doc.querySelectorAll(group)) {
      if (!visible(table)) continue
      let keys, indices
      let firstRow = true
      const records = []
      for (const tr of table.querySelectorAll(row)) {
        if (!visible(tr) || tr.closest(group) !== table) continue
        const cells = Array.from(tr.querySelectorAll(cell)).filter((td) => td.closest(row) === tr)
        if (!cells.length) continue
        if (!keys) {
          // Inspect a first-row heading or explicit headers, never arbitrary body rows.
          if (!firstRow && !tr.querySelector('th, [role="columnheader"]')) continue
          firstRow = false
          const labels = cells.map((td) => {
            const key = normalize(content(td))
            return Object.hasOwn(columns, key) ? columns[key] : null
          })
          if (labels.includes('id') && labels.some((key) => key && key !== 'id')) {
            if (cells.some(spans)) return misaligned
            keys = labels
            indices = cells.map(index)
            if (new Set(indices).size !== cells.length) return misaligned
          }
          continue
        }
        if (
          cells.length !== keys.length ||
          cells.some((td, i) => spans(td) || index(td, i) !== indices[i])
        )
          return misaligned
        const values = []
        keys.forEach((key, i) => {
          if (key) values.push(content(cells[i]))
        })
        records.push(values.map(quote).join('\t'))
      }
      if (records.length)
        tables.push({
          text: [keys.filter(Boolean).join('\t'), ...records].join('\n'),
          count: records.length,
        })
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
