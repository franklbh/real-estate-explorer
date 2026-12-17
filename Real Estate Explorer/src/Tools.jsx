import React, { useMemo, useState } from 'react'
import {
  BookOpen,
  Calculator,
  Compass,
  LandPlot,
  ChevronRight,
  ExternalLink,
  Upload,
  ClipboardCheck,
  Download,
} from 'lucide-react'
import { assessment, assessmentDetail } from './assessment.js'
import {
  canonicalCity,
  checkDirection,
  validateFilters,
  mapDisagrees,
  withAssessmentScope,
} from './engine.js'
import { links } from './geo.js'
import { landReview } from './land.js'
import { money, sheet, download, mediaSummary } from './model.js'
import { reviewQueue } from './review.js'

const tools = {
  queue: ['清单', ClipboardCheck],
  school: ['学区', BookOpen],
  directions: ['朝向', Compass],
  discount: ['估值', Calculator],
  zone: ['规划', LandPlot],
}

function mapSchools(row) {
  return [row.schoolHint, row.elementaryHint].filter(Boolean).join(' · ')
}

function AddressLookup({ geo }) {
  const [city, changeCity] = useState('White Rock')
  const [address, changeAddress] = useState('')
  const [unit, changeUnit] = useState('')
  const result = useMemo(() => geo?.lookupAddress(address, city, unit), [geo, city, address, unit])
  const locator = links(city).find((l) => l.title.includes('School'))
  return (
    <details className="address-lookup">
      <summary>单查门牌 · White Rock 和 Surrey（含 South Surrey）</summary>
      <div className="fields filter-fields">
        <label className="field">
          城市
          <select value={city} onChange={(e) => changeCity(e.target.value)}>
            <option>White Rock</option>
            <option>Surrey</option>
            <option>South Surrey</option>
          </select>
        </label>
        <label className="field">
          Unit（可选）
          <input value={unit} onChange={(e) => changeUnit(e.target.value)} />
        </label>
      </div>
      <label className="field">
        门牌和街道
        <input
          placeholder="14970 Marine Drive"
          value={address}
          onChange={(e) => changeAddress(e.target.value)}
        />
      </label>
      {address.trim() && (
        <div role="status">
          <b>{mapSchools(result || {}) || (geo ? '没有可靠的地图提示' : '正在加载本地地图…')}</b>
          <p>{result?.info || '请核对完整门牌和街道名，按学年在 School Locator 复查。'}</p>
        </div>
      )}
      {locator && (
        <a className="external" href={locator.url} target="_blank" rel="noreferrer">
          {locator.title}
          <ExternalLink size={12} />
        </a>
      )}
    </details>
  )
}

// Reuse the active check (including a Realtor's decision). Without an active filter,
// describe available evidence without inventing a target direction or school.
function inspect(row, tool, filters, percent, year) {
  const check = row.checks.find((c) => c.key === tool)
  const manual = row.override[tool]
  if (manual && check)
    return { label: manual === 'yes' ? '人工确认符合' : '人工确认不符', detail: check.label }
  if (tool === 'discount') {
    const comparison =
      filters.discount === percent && filters.assessmentYear === year
        ? row.comparison
        : assessment(row, year, percent)
    if (comparison.issue)
      return {
        comparison,
        label: row.mode === 'rent' ? '出租不适用' : '待核实',
        detail: comparison.issue,
        pending: row.mode !== 'rent',
      }
    return {
      comparison,
      label: comparison.meets ? '达标' : '未达标',
      detail: row.assessmentYear + ' 年 · ' + money(row.assessed) + ' · ' + assessmentDetail(comparison),
      meets: comparison.meets,
    }
  }
  if (tool === 'directions') {
    const dir = check || checkDirection(row)
    const pending = ['conflict', 'unknown'].includes(dir.status) || dir.source === 'Exposure'
    return {
      label:
        dir.status === 'conflict'
          ? '来源冲突'
          : dir.status === 'unknown'
            ? '缺朝向'
            : dir.source === 'Exposure'
              ? '仅 Exposure'
              : dir.label,
      detail: [mediaSummary(row), dir.detail].filter(Boolean).join(' · '),
      pending,
    }
  }
  const disagreement = mapDisagrees(row, tool) || (tool === 'school' && row.schoolPinConflict)
  if (tool === 'zone') {
    const land = landReview(row)
    return {
      label: disagreement ? '地图不一致' : row.zone ? '挂牌分区' : row.zoneHint ? '地图初筛' : '待核实',
      detail:
        [row.zone || row.zoneHint, land?.title].filter(Boolean).join(' · ') || '需核查分区和地块。',
      pending: disagreement || row.zoneUncertain || !row.zone || !!land,
    }
  }
  const hints = mapSchools(row)
  const verified = row.school && row.schoolYear && check?.status !== 'unknown' && !disagreement
  return {
    label: disagreement
      ? '地图不一致'
      : verified
        ? '核实记录'
        : row.school
          ? '待复查'
          : hints
            ? '地图初筛'
            : '待核实',
    detail:
      [
        row.school && row.school + ' · ' + (row.schoolYear || '缺学年'),
        hints && '地图提示 ' + hints,
        row.schoolPinConflict && row.info,
      ]
        .filter(Boolean)
        .join('。') ||
      row.info ||
      '需按地址和学年复查。',
    pending: !verified,
  }
}

export default function Tools({
  initialTool,
  rows,
  visible,
  filters,
  geo,
  open,
  join,
  apply,
  demo,
  busy,
}) {
  const [tool, select] = useState(initialTool)
  const [all, setAll] = useState(initialTool === 'queue')
  const [pending, setPending] = useState(false)
  const [tag, setTag] = useState('')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(40)
  const [percent, setPercent] = useState(filters.discount || 15)
  const [year, setYear] = useState(filters.assessmentYear || 0)
  const source = all ? rows : visible
  const discount = tool === 'discount'
  const queue = tool === 'queue'
  const proposed = withAssessmentScope({
    ...filters,
    discount: percent,
    assessmentYear: year,
    preferences: filters.preferences.filter((k) => k !== 'discount'),
  })
  const issue =
    discount &&
    (!percent || percent <= 0 || percent > 100
      ? '请填大于 0 且不超过 100 的百分比。'
      : validateFilters(proposed))
  const { items, counts, shortcuts } = useMemo(
    () =>
      queue
        ? reviewQueue(source)
        : {
            items: issue
              ? []
              : source.map((row) => ({ row, ...inspect(row, tool, filters, percent, year) })),
          },
    [queue, issue, source, tool, filters, percent, year],
  )
  const search = canonicalCity(query).toLowerCase()
  const chooseTag = (name) => {
    setTag(name)
    setLimit(40)
  }
  const filtered = items.filter(
    ({ row, pending: needs, tags }) =>
      (!queue || !tag || tags.includes(tag)) &&
      (!pending || needs) &&
      (!search ||
        [row.id, row.address, row.city, canonicalCity(row.city)]
          .join(' ')
          .toLowerCase()
          .includes(search)),
  )
  const years = [
    ...new Set([year, ...source.map((r) => Number(r.assessmentYear))].filter(Boolean)),
  ].sort((a, b) => b - a)
  return (
    <div className="mbody workspace-tools">
      <div className="tool-tabs">
        {Object.entries(tools).map(([key, [label, Icon]]) => (
          <button
            key={key}
            aria-pressed={tool === key}
            onClick={() => {
              select(key)
              if (key === 'queue') setAll(true)
              setTag('')
              setPending(false)
              setLimit(40)
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      <div className="row tool-scope">
        <select
          aria-label="核实范围"
          value={all ? 'all' : 'visible'}
          onChange={(e) => {
            setAll(e.target.value === 'all')
            setTag('')
            setLimit(40)
          }}
        >
          <option value="visible">当前分组 · {visible.length} 套</option>
          <option value="all">整批 · {rows.length} 套</option>
        </select>
        <span>{demo ? '虚构示例' : '本地批次'}</span>
      </div>
      {queue && (
        <>
          <p>只列必需条件待查或有冲突的房源，包含「暂无资料」。图纸和照片数量仅供参考。</p>
          {shortcuts.length > 0 && (
            <div className="task-shortcuts">
              {shortcuts.map((name) => (
                <button
                  className="btn"
                  key={name}
                  aria-pressed={tag === name}
                  onClick={() => chooseTag(tag === name ? '' : name)}
                >
                  {name} · {counts.get(name)} 套
                </button>
              ))}
            </div>
          )}
          <select aria-label="待查项目" value={tag} onChange={(e) => chooseTag(e.target.value)}>
            <option value="">全部待查 · {items.length} 套</option>
            {tag && !counts.has(tag) && <option value={tag}>{tag} · 0 套</option>}
            {[...counts].map(([name, count]) => (
              <option key={name} value={name}>
                {name} · {count} 套
              </option>
            ))}
          </select>
          <small>一套可能有多个待查项目。下方搜索只筛选当前清单。</small>
        </>
      )}
      {tool === 'school' && (
        <>
          <p>地图只作线索。点房源核对门牌、学年和学校。</p>
          <AddressLookup geo={geo} />
        </>
      )}
      {tool === 'directions' && (
        <p>独立屋看后院，公寓看客厅。点房源可测图纸朝向。仅有 Exposure 时可入选，建议复查。</p>
      )}
      {tool === 'zone' && <p>查看分区和 Burnaby R1 地块初筛。点房源查看市府来源和规划条件。</p>}
      {discount && (
        <div className="tool-calc">
          <div className="fields filter-fields">
            <label className="field">
              至少低于评估价 %
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                value={percent || ''}
                onChange={(e) => setPercent(Number(e.target.value))}
              />
            </label>
            <label className="field">
              评估年
              <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
                <option value="0">按每套资料</option>
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
          {issue ? (
            <p className="warning" role="alert">
              {issue}
            </p>
          ) : (
            <p role="status">
              试算 {items.length} 套 · 可比较 {items.filter((i) => i.meets != null).length} 套 · 达标{' '}
              {items.filter((i) => i.meets).length} 套。应用后会保留其他条件，重筛整批出售房源。
            </p>
          )}
          <div className="row">
            <button className="textbtn" onClick={join}>
              <Upload size={14} />
              补充评估表
            </button>
            <span className="space" />
            <button className="btn primary" disabled={!!issue} onClick={() => apply(proposed)}>
              应用为必需条件
            </button>
          </div>
        </div>
      )}
      <input
        aria-label="按编号或地址查找"
        placeholder="搜索 ML #、地址或城市"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="row">
        <b>
          显示 {filtered.length} / {source.length} 套
        </b>
        <span className="space" />
        {queue ? (
          <button
            className="textbtn"
            disabled={busy || !filtered.length}
            onClick={() => download(sheet(filtered.map(({ row }) => row)), 'verification.csv')}
          >
            <Download size={14} />
            导出清单
          </button>
        ) : (
          <label className="row">
            <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
            只看需复查
          </label>
        )}
      </div>
      {filtered.slice(0, limit).map(({ row, label, detail, comparison }) => (
        <button
          key={row.uid}
          className="choice tool-row"
          onClick={() =>
            open(row, comparison && comparison !== row.comparison ? { row, comparison, year } : null)
          }
        >
          <div>
            <b>{row.address || row.id}</b>
            <small>
              {row.address && row.id + ' · '}
              {row.city} · {money(row.price)}
              {row.mode === 'rent' ? ' / 月' : ''}
            </small>
            <p>{detail}</p>
          </div>
          <span>{label}</span>
          <ChevronRight />
        </button>
      ))}
      {filtered.length > limit && (
        <button className="btn more" onClick={() => setLimit(limit + 40)}>
          再显示 40 套
        </button>
      )}
      {!filtered.length && !issue && (
        <p className="hint">没有符合此范围的记录。可切换到整批，或清除关键字。</p>
      )}
    </div>
  )
}
