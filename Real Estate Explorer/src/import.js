import Papa from 'papaparse'
import { directions, fileColumns, normalizeHeading, pageColumns } from '../extension/columns.js'
import { validYear } from './year.js'

const featureTags = {
  AX1: 'Air Conditioning',
  AY1: 'Air Cond./Central',
  AQ4: 'Geothermal',
  AQ5: 'Heat Pump',
  BI4: 'Ocean',
  BI8: 'Water',
  AB4: 'Court Ordered Sale',
}
const booleans = new Set([
  'ftna',
  'ac',
  'ocean',
  'foreclosure',
  'dock',
  'development',
  'planMatched',
  'planHasNorth',
  'assessmentMatched',
  'multiParcel',
])
const numbers = new Set([
  'price',
  'yearBuilt',
  'beds',
  'baths',
  'sqft',
  'lotSqft',
  'assessed',
  'lat',
  'lng',
])
const categories = {
  condo: /^(?:apartment(?:\s*\/\s*condo)?|aptu|apt|condo(?:minium)?|公寓)$/i,
  house:
    /^(?:house(?:\s*\/\s*single family)?|house with acreage|single family(?: detached)?|detached|hse|独立屋)$/i,
  townhouse: /^(?:town ?house|townhome|twnhs|twnh|联排)$/i,
}
const modes = {
  sale: /^(?:sale|for sale|residential(?: attached| detached)?|在售|出售)$/i,
  rent: /^(?:rent(?:al)?|for rent|lease|出租)$/i,
}

export function booleanValue(value) {
  if (/^(?:y|yes|true|1|x|✓|✔|是|有)$/i.test(value)) return true
  if (/^(?:n|no|false|0|否|无)$/i.test(value)) return false
}

export function numericValue(key, value) {
  if (key === 'yearBuilt') return validYear(value) || undefined
  const raw = ['sqft', 'lotSqft'].includes(key)
    ? value.replace(/\s*(?:sq\.?\s*ft\.?|ft²)$/i, '')
    : ['price', 'assessed'].includes(key)
      ? value.replace(/^(?:CAD\s*)?\$?\s*/i, '').replace(/\s*CAD$/i, '')
      : value
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) return
  const n = Number(raw.replaceAll(',', ''))
  if (key === 'lat') return Math.abs(n) <= 90 ? n : undefined
  if (key === 'lng') return Math.abs(n) <= 180 ? n : undefined
  if (n >= 0 && (n > 0 || key === 'beds' || key === 'baths') && n <= Number.MAX_SAFE_INTEGER) return n
}

export function normalizePid(raw) {
  const value = String(raw ?? '').trim()
  if (!/^\d{3}([- ]?)\d{3}\1\d{3}$/.test(value)) return ''
  const digits = value.replace(/\D/g, '')
  return digits === '000000000' ? '' : digits
}

function valueOf(key, value) {
  if (numbers.has(key)) return numericValue(key, value)
  if (booleans.has(key)) return booleanValue(value)
  if (key === 'assessmentYear') return /^\d{4}$/.test(value) ? value : undefined
  if (key === 'type' || key === 'mode') {
    return Object.entries(key === 'type' ? categories : modes).find(([, re]) => re.test(value))?.[0]
  }
  if (key === 'planUrl') {
    try {
      const url = new URL(value)
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href
    } catch {
      return
    }
    return
  }
  if (key === 'exposure' || key === 'rear') {
    const code = key === 'rear' ? /\bAI([1-8])\b/gi : /\bBB([1-8])\b/gi
    return value.replace(code, (_, i) => directions[i - 1])
  }
  return value
}

function append(item, key, text) {
  if (!item[key]) item[key] = text
  else if (!item[key].split(' · ').includes(text)) item[key] += ' · ' + text
}

function readRow(cells, keys, invalid, rentIndex) {
  const item = {}
  const isRental = !!cells[rentIndex]?.trim() || modes.rent.test(cells[keys.indexOf('mode')]?.trim())
  if (isRental) item.mode = 'rent'
  keys.forEach((key, i) => {
    if (!key) return
    const raw = cells[i].trim()
    if (!raw || /^(?:-|—|n\/?a|null|unknown|未知)$/i.test(raw)) return
    if (/^[A-Z]{2}\d$/.test(key)) {
      if (isRental) return
      if (booleanValue(raw) === false) return
      const direction = directions[Number(key[2]) - 1]
      const label = featureTags[key] || direction
      if (!(
        booleanValue(raw) ||
        [key, label, key + label].some((s) => normalizeHeading(s) === normalizeHeading(raw))
      )) {
        invalid.add(key)
        return
      }
      if (key.startsWith('BB')) append(item, 'exposure', direction)
      else if (key.startsWith('AI')) append(item, 'rear', direction)
      else append(item, key.startsWith('BI') ? 'view' : 'features', key + ' ' + label)
      return
    }
    const value = valueOf(key, raw)
    if (value === undefined) {
      invalid.add(key === 'yearBuilt' ? '建造年份 (yearBuilt)' : key)
      if (key === 'multiParcel' || key === 'assessmentMatched') item.assessmentMatched = false
    } else if (['features', 'view', 'exposure', 'rear'].includes(key)) append(item, key, value)
    else if (item[key] === undefined) item[key] = value
  })
  if (item.unit && item.address) {
    const token = (s) => s.replace(/^#/, '').toLowerCase()
    if (token(item.address).split(/[\s-]/, 1)[0] !== token(item.unit)) {
      item.address = '#' + item.unit.replace(/^#/, '') + ' · ' + item.address
    }
  }
  if (item.pid && !normalizePid(item.pid)) {
    invalid.add('PID')
    item.assessmentMatched = false
    if (item.pid.split(/[,;/|]/).filter(Boolean).length > 1) item.multiParcel = true
  }
  return item
}

export function readTable(text) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('请粘贴含表头的房源表格，或选择 CSV 文件。')
  const input = text.replace(/^\uFEFF/, '').replace(/^(?:\s*\r?\n)*(?:sep=[,;\t]\r?\n)?/i, '')
  const header = input.split(/\r?\n|\r/, 1)[0]
  const delimiter = header.includes('\t')
    ? '\t'
    : header.includes(';') && !header.includes(',')
      ? ';'
      : ','
  const { data, errors } = Papa.parse(input, { delimiter, skipEmptyLines: 'greedy' })
  if (errors.length) throw new Error('表格引号不完整，请检查 CSV 或重新复制表格。')
  return { columns: data.shift() || [], data }
}

export function parseListings(text) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('请粘贴含 ML # 表头的房源表格，或选择 CSV 文件。')
  const { columns, data } = readTable(text)
  const rentIndex = columns.findIndex((h) => normalizeHeading(h) === 'monthlyrent')
  const keys = columns.map((h) => {
    const label = normalizeHeading(h)
    if (label === 'monthlyrent') return 'price'
    // A/C is a clue. Only lower-case "ac" in the local template is a verified boolean.
    if (label === 'ac' && h.trim() !== 'ac') return pageColumns.ac
    return Object.hasOwn(fileColumns, label) ? fileColumns[label] : undefined
  })
  if (!keys.includes('id'))
    throw new Error('缺少 ML # 列。请连同表头一起复制，保留每套房源的 MLS 编号。')
  if (keys.filter((key) => key === 'id').length > 1)
    throw new Error('发现多列 MLS 编号，请只保留一列 ML #。')
  for (const field of [
    'pid',
    'yearBuilt',
    'assessed',
    'assessmentYear',
    'multiParcel',
    'assessmentMatched',
  ]) {
    if (keys.filter((key) => key === field).length > 1)
      throw new Error('同一字段重复出现，请只保留一列 ' + field + '。')
  }
  if (!keys.some((key) => key && key !== 'id'))
    throw new Error('请至少增加一列 Address、List Price 或其他房源字段。')

  const records = new Map()
  const warnings = []
  const invalid = new Set()
  let skipped = 0
  let duplicates = 0
  let conflicts = 0
  for (const cells of data) {
    if (cells.length !== keys.length) {
      skipped++
      continue
    }
    const row = readRow(cells, keys, invalid, rentIndex)
    if (!row.id || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(row.id)) {
      skipped++
      continue
    }
    const id = row.id.toUpperCase()
    const original = records.get(id)
    if (!original) {
      records.set(id, row)
      continue
    }
    duplicates++
    // A duplicate ID must never silently transfer one unit's evidence to another.
    const additive = ['features', 'view']
    if (
      Object.keys(row).some((key) => {
        if (key === 'id' || additive.includes(key) || original[key] === undefined) return false
        if (key === 'pid' && normalizePid(row.pid))
          return normalizePid(original.pid) !== normalizePid(row.pid)
        return original[key] !== row[key]
      })
    ) {
      conflicts++
      original.assessmentMatched = false
      continue
    }
    for (const key of Object.keys(row)) {
      if (additive.includes(key)) append(original, key, row[key])
      else if (original[key] === undefined) original[key] = row[key]
    }
  }
  const listings = [...records.values()]
  if (!listings.length) throw new Error('没有可导入的房源。请检查 ML #、每行的列数和金额中的逗号。')
  if (skipped) warnings.push(skipped + ' 行缺少有效 ML # 或列数不符，未导入。')
  if (conflicts) warnings.push(conflicts + ' 行与相同 ML # 的房源资料冲突，仅保留首次记录，请核实。')
  if (invalid.size) warnings.push('部分字段无法识别，请核实 ' + [...invalid].join('、') + '。')
  if (keys.includes(undefined))
    warnings.push(keys.filter((k) => !k).length + ' 列不在导入范围内，已忽略。')
  if (listings.some((row) => !row.mode)) {
    warnings.push('未标明交易类别的房源按出售处理，出租请填写 mode 为 rent。')
    for (const row of listings) row.mode ??= 'sale'
  }
  const missing = ['address', 'price', 'type', 'exposure', 'remarks'].filter(
    (k) => !keys.includes(k) && !(k === 'exposure' && keys.some((key) => /^BB\d$/.test(key))),
  )
  if (missing.length) warnings.push('表格未提供 ' + missing.join('、') + ' 列。')
  return { listings, total: data.length, duplicates, skipped, warnings }
}
