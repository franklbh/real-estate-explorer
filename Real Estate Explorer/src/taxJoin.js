import Papa from 'papaparse'
import { assessmentModeIssue, validAssessmentYear } from './assessment.js'
import {
  booleanValue,
  normalizePid,
  numericValue,
  readTable,
  fileKey,
  propertyAddress,
  sameCity,
  sameUnit,
  transactionMode,
} from './import.js'

const fields = [
  'id',
  'pid',
  'assessed',
  'assessmentYear',
  'multiParcel',
  'assessmentMatched',
  'unit',
  'address',
  'city',
]
const clean = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase()

// Keep leading zeroes in spreadsheets by using the conventional BC PID format.
export function taxTemplate(listings) {
  return Papa.unparse(
    [
      ['ML #', 'PID', 'Actual Total', 'Assessment Year', 'Multi Parcel'],
      ...listings.map((listing) => [
        listing.id,
        normalizePid(listing.pid).replace(/^(...)(...)(...)$/, '$1-$2-$3'),
        '',
        '',
        listing.multiParcel ? 'Yes' : '',
      ]),
    ],
    { escapeFormulae: true },
  )
}

function indexBy(listings, getKey) {
  const index = new Map()
  for (const listing of listings) {
    const key = getKey(listing)
    if (!key) continue
    if (!index.has(key)) index.set(key, [])
    index.get(key).push(listing)
  }
  return index
}

export function prepareTaxJoin(listings, text) {
  const { columns, data } = readTable(text)
  const keys = columns.map(fileKey)
  for (const key of fields) {
    if (keys.filter((k) => k === key).length > 1)
      throw new Error('同一字段重复出现，请只保留一列 ' + key + '。')
  }
  if (!keys.includes('id') && !keys.includes('pid'))
    throw new Error('请提供 PID 或 ML # 列。仅凭地址无法匹配。')
  if (!keys.includes('assessed'))
    throw new Error('请提供 BC Assessment 的 Actual Total 列。地税、土地或建筑分项不能作为总额。')
  if (!keys.includes('assessmentYear'))
    throw new Error('请提供 Assessment Year 列。仅凭 Tax Year 无法确认评估年。')
  if (!data.length) throw new Error('表格只有表头，请加入评估数据。')

  const byId = indexBy(listings, (listing) => clean(listing.id))
  const byPid = indexBy(listings, (listing) => normalizePid(listing.pid))
  const references = new Map()
  const rows = data.map((cells, i) => {
    const row = { rowNumber: i + 2, malformed: cells.length !== keys.length }
    keys.forEach((key, j) => {
      const raw = cells[j]?.trim() || ''
      if (fields.includes(key)) row[key] = raw
      const mode = transactionMode(key, raw)
      if (mode && mode !== 'sale') row.invalidMode = true
    })
    const id = clean(row.id)
    const pid = normalizePid(row.pid)
    row.invalidPid = row.pid && !pid
    row.ids = byId.get(id) || []
    row.pids = byPid.get(pid) || []
    // Count references before validation, including a second row that uses the other identifier.
    row.references = [...new Set([...row.ids, ...row.pids])]
    if (id) row.references.push('id:' + id)
    if (pid) row.references.push('pid:' + pid)
    for (const ref of row.references) references.set(ref, (references.get(ref) || 0) + 1)
    return row
  })

  const patches = []
  const issues = []
  let unchanged = 0
  for (const row of rows) {
    const reject = (reason) => issues.push({ row: row.rowNumber, reason })
    if (row.malformed) {
      reject('列数不一致，请检查金额中的逗号。')
      continue
    }
    if (!row.id && !row.pid) {
      reject('缺少 PID 和 ML #。')
      continue
    }
    if (row.multiParcel && booleanValue(row.multiParcel) !== false) {
      reject('多地块或地块数量不明确。')
      continue
    }
    if (row.assessmentMatched && booleanValue(row.assessmentMatched) !== true) {
      reject('评估资料标注为未匹配。')
      continue
    }
    if (row.invalidPid) {
      reject('PID 需为单个九位编号，请检查多地块或丢失的前导零。')
      continue
    }
    if (row.ids.length > 1 || row.pids.length > 1) {
      reject('当前批次中同一编号对应多套房源。')
      continue
    }
    if (row.references.some((ref) => references.get(ref) > 1)) {
      reject('评估表重复引用同一编号或房源，请只保留一条。')
      continue
    }
    if (row.id && row.pid && row.ids[0] !== row.pids[0]) {
      reject('PID 与 ML # 未同时匹配同一套房源。')
      continue
    }
    const listing = row.ids[0] || row.pids[0]
    if (!listing) {
      reject('当前批次找不到对应房源。')
      continue
    }
    if (assessmentModeIssue(listing.mode) || row.invalidMode) {
      reject('房源或评估表标注出租，或买租类别不明确。')
      continue
    }
    const listingPid = normalizePid(listing.pid)
    if (listing.multiParcel || listing.assessmentMatched === false || (listing.pid && !listingPid)) {
      reject('挂牌涉及多地块或物业资料有冲突。')
      continue
    }
    if (listingPid && byPid.get(listingPid)?.length > 1) {
      reject('同一 PID 对应多套挂牌，请核实物业。')
      continue
    }
    const incomingAddress = propertyAddress(row.address, row.unit)
    if (
      (row.city && !sameCity(row.city, listing.city)) ||
      (row.unit && (!listing.unit || !sameUnit(row.unit, listing.unit))) ||
      (row.address &&
        (!incomingAddress ||
          clean(incomingAddress) !== clean(propertyAddress(listing.address, listing.unit))))
    ) {
      reject('城市、Unit 或地址不一致，无法核实。')
      continue
    }
    const assessed = numericValue('assessed', row.assessed)
    if (!assessed) {
      reject('缺少有效的正数评估总额。')
      continue
    }
    const assessmentYear = row.assessmentYear
    if (!validAssessmentYear(assessmentYear)) {
      reject('缺少四位评估年。')
      continue
    }
    if (listing.assessed === assessed && String(listing.assessmentYear) === assessmentYear) {
      unchanged++
      continue
    }
    if (
      (listing.assessed != null && listing.assessed !== assessed) ||
      (listing.assessmentYear && String(listing.assessmentYear) !== assessmentYear)
    ) {
      reject('与已有评估额或年份冲突，保留原记录。')
      continue
    }
    patches.push({ id: listing.id, assessed, assessmentYear })
  }
  return { total: rows.length, patches, unchanged, issues }
}
