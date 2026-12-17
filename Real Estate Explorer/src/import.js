import Papa from 'papaparse'
import {
  directions,
  featureTags,
  fileColumns,
  missingValue as empty,
  normalizeHeading,
  pageColumns,
} from '../extension/columns.js'
import { validAmount, validAssessmentYear } from './assessment.js'
import { measurements } from './budget.js'
import { validYear } from './year.js'

export const previewFields = {
  address: '地址',
  unit: 'Unit',
  city: '城市',
  type: '房型',
  price: '挂牌价 / 月租',
  status: '状态',
  yearBuilt: '建造年份',
  beds: '卧室',
  baths: '卫浴',
  sqft: '室内面积',
  exposure: 'Exposure',
  rear: '后院朝向',
  features: 'Features',
  remarks: 'Public Remarks',
  view: 'View',
  pid: 'PID',
  assessed: '评估总额',
  assessmentYear: '评估年',
}
const fieldLabel = (key) => (previewFields[key] ? previewFields[key] + ' (' + key + ')' : key)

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
    /^(?:house(?:\s*\/\s*single family)?|house with acreage|single family(?: detached)?|detached|hse|house\/single family detached|独立屋)$/i,
  townhouse: /^(?:town ?house|townhome|twnhs|twn|twnh|联排)$/i,
}
const modes = {
  sale: /^(?:sale|for sale|residential(?: attached| detached)?|在售|出售)$/i,
  rent: /^(?:rent(?:al)?|for rent|(?:for |residential )?lease|residential rental|出租)$/i,
}

export function booleanValue(value) {
  if (/^(?:y|yes|true|1|x|✓|✔|是|有)$/i.test(value)) return true
  if (/^(?:n|no|false|0|否|无)$/i.test(value)) return false
}

export function numericValue(key, value) {
  if (key === 'yearBuilt') return validYear(value) || undefined
  const raw = ['sqft', 'lotSqft'].includes(key)
    ? value.replace(/\s*(?:sq\.?\s*ft\.?|ft²|sf)$/i, '')
    : ['price', 'assessed'].includes(key)
      ? value.replace(/^(?:CAD\s*|CA?(?=\$))?\$?\s*/i, '').replace(/\s*CAD$/i, '')
      : value
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) return
  const n = Number(raw.replaceAll(',', ''))
  if (key === 'beds' || key === 'baths') {
    const { step } = measurements.find((m) => m.field === key)
    return n >= 0 && Number.isSafeInteger(n / step) ? n : undefined
  }
  if (key === 'price' || key === 'assessed' || key === 'sqft')
    return validAmount(n) && !/\.\d{3,}$/.test(raw) ? n : undefined
  if (key === 'lat') return Math.abs(n) <= 90 ? n : undefined
  if (key === 'lng') return Math.abs(n) <= 180 ? n : undefined
  if (n > 0 && n <= Number.MAX_SAFE_INTEGER) return n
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
  if (key === 'assessmentYear') return validAssessmentYear(value) ? value : undefined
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
  return value
}

const unitKey = (value) =>
  String(value ?? '')
    .trim()
    .replace(/^#\s*/, '')
    .toUpperCase()
export const sameUnit = (a, b) => unitKey(a) === unitKey(b)

// A numbered road (14864 17 Avenue) must retain its civic number even if it happens to match Unit.
export function civicAddress(address, unit) {
  const street = String(address ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!street || !unitKey(unit)) return street
  const explicit =
    street.match(/^(?:#\s*|(?:unit|suite) #?)(\w+)(?:\s*[-·,]\s*|\s+)(.+)$/i) ||
    street.match(/^(\w+)\s*[-·]\s*(\d.+)$/)
  if (explicit) return sameUnit(explicit[1], unit) ? explicit[2] : null
  const implicit = street.match(/^(\w+) (\d+\w* \S+ .+)$/)
  return implicit && sameUnit(implicit[1], unit) ? implicit[2] : street
}

export function propertyAddress(address, unit) {
  const street = civicAddress(address, unit)
  return street && unitKey(unit) ? '#' + unitKey(unit) + ' · ' + street : street
}

function append(item, key, text) {
  if (!item[key]) item[key] = text
  else if (item[key] !== text)
    item[key] = [...new Set([...item[key].split(' · '), ...text.split(' · ')])].join(' · ')
}

const templateOnly = ['ac', 'ocean', 'foreclosure', 'dock', 'development', 'ftna', 'school', 'remarks']

export function fileKey(heading) {
  const label = normalizeHeading(heading)
  // Only exact lower-case template names or explicit verified aliases carry conclusions.
  if (templateOnly.includes(label) && heading.trim() !== label) return pageColumns[label]
  return Object.hasOwn(fileColumns, label) ? fileColumns[label] : undefined
}

const groups = ['features', 'view', 'exposure', 'rear']
const featureCode = /^[A-Z]{2}\d+$/
function fieldFor(key) {
  if (key === 'monthlyRent') return 'price'
  if (key === 'rentalStatus') return 'status'
  if (key === 'listingType') return 'mode'
  if (!featureCode.test(key)) return key
  return { BB: 'exposure', AI: 'rear', BI: 'view' }[key.slice(0, 2)] || 'features'
}

function tagValue(key, raw) {
  const label = featureTags[key] || directions[Number(key[2]) - 1]
  if (booleanValue(raw) === false) return ''
  if (/^[−-]|[?？]/.test(raw)) return
  if (
    booleanValue(raw) ||
    [key, label, key + label].some((s) => normalizeHeading(s) === normalizeHeading(raw))
  )
    return featureTags[key] ? key + ' ' + label : label
}

// Keep a negative flag with its label, so "BB5=0 South" cannot become "South".
// Rental uses a different codebook. Keep the words but drop the codes.
const groupedCode =
  /(?:(\bno|\bnot|\bwithout|否|无|没有|^[-−!])\s*)?\b(BB|AI|AX|AY|AQ|BI|AO|AB)\s*(\d{1,2})\b(?:\s*(?:[:=：（(-]\s*)?(no|false|n|0|yes|true|y|1|否|无|是|有)(?![\p{L}\p{N}])[)）]?)?/giu
function groupValue(key, raw, rental) {
  return raw
    .replace(/[^,，;；|·/\n]+/g, (part) => {
      let negative = false
      const value = part.replace(groupedCode, (_, denied, group, n, flag) => {
        if (denied || booleanValue(flag) === false) negative = true
        if (rental || negative) return ''
        const code = group.toUpperCase() + n
        if (key === 'exposure' || key === 'rear')
          return fieldFor(code) === key ? directions[n - 1] || '' : ''
        return code
      })
      return negative ? '' : value
    })
    .replace(/^[,，;；|·/\s]+|[,，;；|·/\s]+$/g, '')
}

function readRow(cells, keys, columns, invalid) {
  const item = {}
  let conflict = false
  function put(key, value) {
    if (item[key] !== undefined && item[key] !== value) {
      invalid(key)
      conflict = true
    } else item[key] = value
  }

  // Decide the transaction before interpreting any Residential feature codes, in any column order.
  const values = []
  keys.forEach((key, i) => {
    if (!key) return
    const raw = cells[i].trim()
    if (
      !raw ||
      (empty.test(raw) &&
        !['multiParcel', 'assessmentMatched', 'planMatched', 'planHasNorth'].includes(key))
    )
      return
    if (key === 'monthlyRent' || key === 'rentalStatus') put('mode', 'rent')
    if (key === 'mode' || key === 'type' || key === 'listingType') {
      const mode = valueOf('mode', raw)
      if (mode) {
        columns.add('mode')
        put('mode', mode)
        return
      }
      if (key === 'mode') {
        invalid('mode')
        conflict = true
        return
      }
      if (/^(?:mls?|exclusive) listing$/i.test(raw)) return
      key = 'type'
      columns.add(key)
    }
    values.push([key, raw])
  })
  for (const [source, raw] of values) {
    const key = fieldFor(source)
    let value
    if (featureCode.test(source)) {
      if (item.mode === 'rent') continue
      value = tagValue(source, raw)
    } else if (groups.includes(key)) {
      value = groupValue(key, raw, item.mode === 'rent')
    } else value = valueOf(key, raw)
    if (value === undefined) {
      invalid(key)
      if (key === 'multiParcel' || key === 'assessmentMatched') item.assessmentMatched = false
      if (key === 'planHasNorth' || key === 'planMatched') item[key] = false
    } else if (value === '') continue
    else if (groups.includes(key)) append(item, key, value)
    else put(key, value)
  }
  if (item.unit && !unitKey(item.unit)) {
    invalid('unit')
    conflict = true
  }
  if (item.unit && item.address) {
    item.address = propertyAddress(item.address, item.unit)
    if (!item.address) {
      invalid('unit')
      conflict = true
    }
  }
  if (item.pid && !normalizePid(item.pid)) {
    invalid('pid')
    item.assessmentMatched = false
    if (item.pid.split(/[,;/|]/).filter(Boolean).length > 1) item.multiParcel = true
    delete item.pid
  }
  return conflict ? null : item
}

export function readTable(text) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('请粘贴含表头的房源表格，或选择 CSV 文件。')
  if (/[\0\uFFFD]/.test(text)) throw new Error('文件含有无法读取的字符，请另存为 UTF-8 CSV 后再导入。')
  let input = text.replace(/^\uFEFF/, '').replace(/^(?:[ \t]*\r?\n)+/, '')
  const sep = input.match(/^sep=([,;\t])\r?\n/i)
  if (sep) input = input.slice(sep[0].length)
  const header = input.split(/\r?\n|\r/, 1)[0].replace(/"[^"]*"/g, '')
  const delimiter =
    sep?.[1] ||
    (header.includes('\t') ? '\t' : header.includes(';') && !header.includes(',') ? ';' : ',')
  const { data, errors } = Papa.parse(input, { delimiter, skipEmptyLines: 'greedy' })
  if (errors.length) throw new Error('表格引号不完整，请检查 CSV 或重新复制表格。')
  return { columns: data.shift() || [], data }
}

function mergeRows(incoming, existing) {
  const records = new Map((existing || []).map((row) => [row.id.toUpperCase(), row]))
  let duplicates = 0,
    conflicts = 0,
    updated = 0,
    defaultedMode = 0
  for (const row of incoming) {
    const id = row.id.toUpperCase()
    const original = records.get(id)
    if (!original) {
      if (!row.mode) defaultedMode++
      records.set(id, row.mode ? row : { ...row, mode: 'sale' })
      continue
    }
    duplicates++
    const combined = { ...original }
    let conflict =
      !sameUnit(original.unit, row.unit) ||
      !!original.address !== !!row.address ||
      original.mode !== (row.mode || 'sale')
    for (const [key, value] of Object.entries(row)) {
      if (key === 'id' || key === 'unit') continue
      if (key === 'features' || key === 'view') append(combined, key, value)
      else if (original[key] === undefined) combined[key] = value
      else if (key === 'pid' && normalizePid(value))
        conflict ||= normalizePid(original.pid) !== normalizePid(value)
      else conflict ||= String(original[key]).toUpperCase() !== String(value).toUpperCase()
    }
    const changed = Object.keys(combined).some((key) => combined[key] !== original[key])
    // Cross-file updates need more than an ID. Never change an existing saved record's identity.
    if (existing && changed) {
      const sameParcel =
        normalizePid(original.pid) && normalizePid(original.pid) === normalizePid(row.pid)
      if ((!original.address && !sameParcel) || row.assessmentMatched === false || row.multiParcel)
        conflict = true
    }
    if (conflict) {
      conflicts++
      if (!existing) records.set(id, { ...original, assessmentMatched: false })
    } else if (changed) {
      records.set(id, combined)
      updated++
    }
  }
  return { listings: [...records.values()], duplicates, conflicts, updated, defaultedMode }
}

const conflictMessage = (count) => count + ' 行与相同 ML # 的资料冲突或无法核实地址，保留原记录。'

export function appendBatch(current, incoming) {
  const { listings, duplicates, updated, conflicts } = mergeRows(incoming.listings, current.listings)
  const invalidCounts = { ...current.invalidCounts }
  for (const [field, count] of Object.entries(incoming.invalidCounts || {}))
    invalidCounts[field] = (invalidCounts[field] || 0) + count
  const warnings = new Set([...(current.warnings || []), ...(incoming.warnings || [])])
  if (conflicts) warnings.add('追加时有 ' + conflictMessage(conflicts))
  const batch = {
    name: '合并批次',
    listings,
    total: current.total + incoming.total,
    skipped: current.skipped + incoming.skipped,
    duplicates: current.duplicates + incoming.duplicates + duplicates,
    conflicts: (current.conflicts || 0) + (incoming.conflicts || 0) + conflicts,
    columns: [...new Set([...(current.columns || []), ...(incoming.columns || [])])],
    invalidCounts,
    warnings: [...warnings],
  }
  return { batch, added: listings.length - current.listings.length, updated, conflicts }
}

export function parseListings(text) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('请粘贴含 ML # 表头的房源表格，或选择 CSV 文件。')
  const { columns: headers, data } = readTable(text)
  const keys = headers.map(fileKey)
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

  const columns = new Set(keys.filter(Boolean).map(fieldFor))
  if (keys.includes('monthlyRent') || keys.includes('rentalStatus')) columns.add('mode')
  const warnings = []
  const invalidCounts = {}
  const invalid = (key) => {
    invalidCounts[key] = (invalidCounts[key] || 0) + 1
  }
  const rows = []
  let skipped = 0
  for (const cells of data) {
    if (cells.length !== keys.length) {
      skipped++
      continue
    }
    const row = readRow(cells, keys, columns, invalid)
    if (!row || !row.id || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(row.id) || fileKey(row.id) === 'id') {
      skipped++
      continue
    }
    rows.push(row)
  }
  const { listings, duplicates, conflicts, defaultedMode } = mergeRows(rows)
  if (!listings.length)
    throw new Error('没有可导入的房源。请检查 ML #、每行列数、买租类别和同一行里互相矛盾的字段。')
  if (skipped) warnings.push(skipped + ' 行的编号、列数或字段有问题，已跳过。')
  if (conflicts) warnings.push(conflictMessage(conflicts))
  const invalidKeys = Object.keys(invalidCounts)
  if (invalidKeys.length)
    warnings.push('部分字段无法识别，请核实 ' + invalidKeys.map(fieldLabel).join('、') + '。')
  const ignored = keys.filter((k) => !k).length
  if (ignored) warnings.push(ignored + ' 列不在导入范围内，已忽略。')
  if (defaultedMode)
    warnings.push(defaultedMode + ' 套未标明买租类别，按出售处理。出租请填写 mode 为 rent。')
  const missing = ['address', 'price', 'type', 'exposure', 'remarks'].filter((k) => !columns.has(k))
  if (missing.length)
    warnings.push('表格未提供 ' + missing.map((key) => previewFields[key]).join('、') + ' 列。')
  return {
    listings,
    total: data.length,
    duplicates,
    skipped,
    warnings,
    conflicts,
    columns: [...columns],
    invalidCounts,
    defaultedMode,
  }
}
