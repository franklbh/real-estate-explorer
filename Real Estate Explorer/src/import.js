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
import { canonicalCity } from './engine.js'
import { validYear } from './year.js'

// Availability helps route a review. It is never evidence of a particular feature.
const mediaCounts = {
  planCount: '图纸数',
  docCount: '附件数',
  photoCount: '照片数',
}
const media = { ...mediaCounts, planUrl: 'Floor Plan 链接', photoCaption: '公开照片说明' }
// Carry the restrictions with the facts, even when the flags appear only on the spreadsheet.
const pairedKeys = [
  ...Object.keys(media),
  'pid',
  'assessed',
  'assessmentYear',
  'multiParcel',
  'assessmentMatched',
  'planMatched',
  'planHasNorth',
]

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
  ...media,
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
const rentalFields = ['monthlyRent', 'rentalStatus']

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

// Both listing imports and assessment joins must honor all supplied transaction signals.
export function transactionMode(key, raw) {
  const rental = rentalFields.includes(key)
  if (!rental && key !== 'mode' && key !== 'listingType' && key !== 'type') return
  if (key === 'mode' && /^(?:unknown|未知)$/i.test(raw)) return 'unknown'
  if (!raw || empty.test(raw)) return
  if (rental) return 'rent'
  for (const [mode, re] of Object.entries(modes)) if (re.test(raw)) return mode
  if (key === 'mode') return 'invalid'
}

function valueOf(key, value) {
  if (Object.hasOwn(mediaCounts, key))
    return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : undefined
  if (numbers.has(key)) return numericValue(key, value)
  if (booleans.has(key)) return booleanValue(value)
  if (key === 'assessmentYear') return validAssessmentYear(value) ? value : undefined
  if (key === 'type') return Object.entries(categories).find(([, re]) => re.test(value))?.[0]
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
export const sameCity = (a, b) => canonicalCity(a).toUpperCase() === canonicalCity(b).toUpperCase()

// A numbered road (14864 17 Avenue) must retain its civic number even if it happens to match Unit.
export function civicAddress(address, unit) {
  const street = String(address ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!street || !unitKey(unit)) return street
  const explicit =
    street.match(/^(?:#|(?:unit|suite|apt\.?|apartment) #?)\s*(\w+)(?:\s*[\p{Pd}·,]\s*|\s+)(.+)$/iu) ||
    street.match(/^(\w+)\s*[\p{Pd}·]\s*(\d.+)$/u)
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

const templateOnly = new Map(
  ['ac', 'ocean', 'foreclosure', 'dock', 'development', 'ftna', 'school', 'remarks', 'photoCaption'].map(
    (key) => [normalizeHeading(key), key],
  ),
)

export function fileKey(heading) {
  const label = normalizeHeading(heading)
  // Only exact template names or explicit public/verified aliases carry these fields.
  if (templateOnly.has(label) && heading.trim() !== templateOnly.get(label)) return pageColumns[label]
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

function readRow(cells, keys, columns, invalid, flags) {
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
    const mode = transactionMode(key, raw)
    if (
      !raw ||
      (!mode &&
        empty.test(raw) &&
        !['multiParcel', 'assessmentMatched', 'planMatched', 'planHasNorth'].includes(key))
    )
      return
    if (mode === 'invalid') {
      invalid('mode')
      conflict = true
      return
    }
    if (mode) {
      columns.add('mode')
      put('mode', mode === 'unknown' ? null : mode)
      if (!rentalFields.includes(key)) return
    } else if (key === 'type' || key === 'listingType') {
      if (/^(?:mls?|exclusive) listing$/i.test(raw)) return
      key = 'type'
      columns.add(key)
    }
    values.push([key, raw, flags?.[i]?.[1]])
  })
  const skipCodes = item.mode === 'rent' || item.mode === null
  for (const [source, raw, expectedId] of values) {
    const key = fieldFor(source)
    let value
    if (featureCode.test(source)) {
      if (skipCodes) continue
      if (!expectedId || expectedId === raw) value = tagValue(source, expectedId ? '1' : raw)
    } else if (groups.includes(key)) {
      value = groupValue(key, raw, skipCodes)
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

// Custom Export uses the feature's numeric ID, not a truthy flag. Only the
// exact header/ID pairs in the Residential Attached template have this meaning.
const paragonFlags = new Map([
  ['Unit AIRCO', ['AX1', '540']],
  ['Amenities AIRCO', ['AY1', '581']],
  ['Heating GEOTH', ['AQ4', '497']],
  ['Heating HPUMP', ['AQ5', '498']],
  ['Seller CRTSL', ['AB4', '357']],
  ['Faces E', ['BB1', '635']],
  ['Faces N', ['BB2', '636']],
  ['Faces NE', ['BB3', '637']],
  ['Faces NW', ['BB4', '638']],
  ['Faces S', ['BB5', '639']],
  ['Faces SE', ['BB6', '640']],
  ['Faces SW', ['BB7', '641']],
  ['Faces W', ['BB8', '642']],
  ['View OCE', ['BI4', '2033']],
  ['View WAT', ['BI8', '2037']],
  ['Site MARIN', ['AO12', '475']],
  ['Site WATFP', ['AO22', '485']],
])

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
  // The downloaded TXT uses literal tabs. Quotes in Public Remarks are prose,
  // including when a sentence begins with a quote. Other TSVs still support quoting.
  const rawColumns = header.split('\t')
  const custom =
    delimiter === '\t' &&
    ['ML #', 'Unit AIRCO', 'Faces S', 'Faces SE'].every((k) => rawColumns.includes(k))
  const { data, errors } = Papa.parse(input, {
    delimiter,
    skipEmptyLines: 'greedy',
    fastMode: custom || undefined,
  })
  if (errors.length) throw new Error('表格引号不完整，请检查 CSV 或重新复制表格。')
  return { columns: data.shift() || [], data, custom }
}

// A completed assessment, dated catchment or coordinate must have appeared together on one row.
const pairs = [
  ['assessed', 'assessmentYear'],
  ['school', 'schoolYear'],
  ['lat', 'lng'],
]

function splitPair(original, combined, row) {
  return pairs.some(([a, b]) => {
    const complete = (source) => source[a] != null && source[b] != null
    return complete(combined) && !complete(original) && !complete(row)
  })
}

function statusName(value) {
  const name = String(value ?? '').toUpperCase()
  return name === 'A' ? 'ACTIVE' : name === 'S' ? 'SOLD' : name
}

function sameField(key, a, b) {
  if (Object.hasOwn(media, key)) return a === b
  if (key === 'status') return statusName(a) === statusName(b)
  if (key === 'city') return sameCity(a, b)
  if (key === 'pid') {
    const pid = normalizePid(a)
    return !!pid && pid === normalizePid(b)
  }
  return String(a).toUpperCase() === String(b).toUpperCase()
}

function mergeRows(incoming, existing, getEdits) {
  const records = new Map((existing || []).map((row) => [row.id.toUpperCase(), row]))
  let duplicates = 0,
    conflicts = 0,
    updated = 0,
    defaultedMode = 0
  for (const row of incoming) {
    const id = row.id.toUpperCase()
    const original = records.get(id)
    if (!original) {
      if (row.mode === undefined) defaultedMode++
      records.set(id, row.mode === undefined ? { ...row, mode: 'sale' } : row)
      continue
    }
    duplicates++
    const combined = { ...original }
    let conflict =
      !sameUnit(original.unit, row.unit) ||
      !!original.address !== !!row.address ||
      original.mode !== (row.mode === undefined ? 'sale' : row.mode)
    for (const [key, value] of Object.entries(row)) {
      if (key === 'id' || key === 'unit') continue
      if (key === 'features' || key === 'view') append(combined, key, value)
      else if (original[key] === undefined) combined[key] = value
      else conflict ||= !sameField(key, original[key], value)
    }
    const changed = Object.keys(combined).some((key) => combined[key] !== original[key])
    if (changed && !conflict) {
      // Only an empty placeholder (ML # and mode) in the same file has no facts to mix.
      if (!original.address && !sameField('pid', original.pid, row.pid))
        conflict = !!existing || Object.keys(original).some((key) => key !== 'id' && key !== 'mode')
      if (existing && (row.assessmentMatched === false || row.multiParcel)) conflict = true
    }
    // Validate both the displayed data and the source restored by undo. Never copy edits into it.
    const incomplete = changed && splitPair(original, combined, row)
    const edits = changed && !conflict && getEdits?.(original)
    if (edits) {
      conflict =
        Object.entries(edits).some(
          ([key, value]) => row[key] !== undefined && !sameField(key, value, row[key]),
        ) || splitPair({ ...original, ...edits }, { ...combined, ...edits }, row)
    }
    if (conflict || incomplete) {
      conflicts++
      // Incomplete pairs alone do not invalidate a later complete source for the same property.
      if (!existing && conflict) records.set(id, { ...original, assessmentMatched: false })
    } else if (changed) {
      records.set(id, combined)
      updated++
    }
  }
  return { listings: [...records.values()], duplicates, conflicts, updated, defaultedMode }
}

const conflictMessage = (count) => count + ' 行与相同 ML # 的资料冲突或无法核实地址，保留原记录。'

export function appendBatch(current, incoming, getEdits) {
  const { listings, duplicates, updated, conflicts } = mergeRows(
    incoming.listings,
    current.listings,
    getEdits,
  )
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

// Match the same search by ML #, never by row order. Only the standard
// spreadsheet supplies a complete address. Do not infer a unit from its tokens.
function addressLookup(batch, count) {
  const issue = '两份表格的编号、地址或挂牌资料不一致。请从同一次搜索重新导出全部房源。'
  if (batch.skipped || batch.duplicates || batch.invalidCounts.pid || batch.listings.length !== count)
    throw new Error(issue)
  const byId = new Map(batch.listings.map((r) => [r.id.toUpperCase(), r]))
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toUpperCase()
  return (row, street) => {
    const id = row.id.toUpperCase()
    const original = byId.get(id)
    const address = normalize(original?.address || '')
    const name = normalize(street)
    const pos = (address + ' ').lastIndexOf(' ' + name + ' ')
    if (!original || !name || pos < 0 || !/\b\d+[A-Z]?$/.test(address.slice(0, pos)))
      throw new Error(issue)
    if (
      original.mode !== 'sale' ||
      (row.mode !== undefined && row.mode !== 'sale') ||
      !original.price ||
      !original.city ||
      !original.status ||
      !row.status ||
      !sameField('status', original.status, row.status) ||
      !sameCity(original.city, row.city) ||
      original.price !== row.price ||
      ['type', 'beds', 'baths', 'yearBuilt', 'sqft'].some(
        (k) => original[k] != null && row[k] != null && original[k] !== row[k],
      )
    )
      throw new Error(issue)
    byId.delete(id)
    const joined = { ...row, address: original.address }
    if (original.unit) joined.unit = original.unit
    for (const key of pairedKeys) {
      if (original[key] == null) continue
      if (row[key] != null && !sameField(key, original[key], row[key])) throw new Error(issue)
      joined[key] = original[key]
    }
    if (splitPair(original, joined, row)) throw new Error(issue)
    return joined
  }
}

export function parseListings(text, companion) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('请粘贴含 ML # 表头的房源表格，或选择 CSV 文件。')
  const table = readTable(text)
  if (companion === undefined) return parseTable(table)
  const other = readTable(companion)
  if (table.custom === other.custom)
    throw new Error('请一起选择普通 CSV 和 Real Estate Explorer 的 Custom Export 文件。')
  const [custom, standard] = table.custom ? [table, other] : [other, table]
  const sheet = parseTable(standard)
  const result = parseTable(custom, addressLookup(sheet, custom.data.length))
  for (const key of pairedKeys) {
    if (sheet.columns.includes(key) && !result.columns.includes(key)) result.columns.push(key)
    if (sheet.invalidCounts[key]) {
      result.invalidCounts[key] = (result.invalidCounts[key] || 0) + sheet.invalidCounts[key]
      result.warnings.push('普通 CSV 有无效的' + fieldLabel(key) + '，请核对原表。')
    }
  }
  return result
}

function parseTable({ columns: headers, data, custom }, attachAddress) {
  const flags = custom ? headers.map((h) => paragonFlags.get(h)) : null
  const keys = headers.map((h, i) => flags?.[i]?.[0] || fileKey(h))
  const street = headers.indexOf('Street Name')
  if (
    custom &&
    (street < 0 ||
      headers.lastIndexOf('Street Name') !== street ||
      keys.includes('address') ||
      keys.includes('unit'))
  )
    throw new Error('请使用 Real Estate Explorer 模板中的 Street Name 列，另选普通 CSV 补齐完整地址。')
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
  if (attachAddress) columns.add('address')
  if (rentalFields.some((key) => keys.includes(key))) columns.add('mode')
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
    const row = readRow(cells, keys, columns, invalid, flags)
    if (!row || !row.id || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(row.id) || fileKey(row.id) === 'id') {
      skipped++
      continue
    }
    rows.push(attachAddress ? attachAddress(row, cells[street]) : row)
  }
  if (attachAddress && (skipped || invalidCounts.pid))
    throw new Error('Custom Export 含有无效行或 PID，请重新导出后配对。')
  const { listings, duplicates, conflicts, defaultedMode } = mergeRows(rows)
  if (!listings.length)
    throw new Error('没有可导入的房源。请检查 ML #、每行列数、买租类别和同一行里互相矛盾的字段。')
  if (skipped) warnings.push(skipped + ' 行的编号、列数或字段有问题，已跳过。')
  if (conflicts) warnings.push(conflictMessage(conflicts))
  const invalidKeys = Object.keys(invalidCounts)
  if (invalidKeys.length)
    warnings.push('部分字段无法识别，请核实 ' + invalidKeys.map(fieldLabel).join('、') + '。')
  if (custom && !attachAddress)
    warnings.push('Custom Export 只有街名。请同时选择同一批次的普通 CSV 来补齐门牌和 Unit。')
  const ignored = keys.filter((k, i) => !k && headers[i].trim() && !(custom && i === street)).length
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
