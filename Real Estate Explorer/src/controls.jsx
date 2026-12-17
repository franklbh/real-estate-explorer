import React, { useRef, useEffect, useState } from 'react'
import {
  ArrowUp,
  Plus,
  Sparkles,
  SlidersHorizontal,
  RotateCcw,
  MapPin,
  Building2,
  BedDouble,
  Bath,
  Compass,
  Wind,
  BookOpen,
  Tag,
  ChevronRight,
  House,
  FileSpreadsheet,
  X,
  Download,
  ArrowRight,
  BadgePercent,
  Waves,
  Gavel,
  Anchor,
  LandPlot,
  Blocks,
  History,
  CalendarDays,
} from 'lucide-react'
import { emptyFilters, validateFilters, withMode } from './engine.js'
import { scenarios } from './demo.js'
import { parseListings } from './import.js'
import {
  names,
  types,
  special,
  activeKeys,
  label,
  dirs,
  flip,
  toggle,
  download,
  csvHeader,
} from './model.js'

export const icons = {
  cities: MapPin,
  type: Building2,
  mode: House,
  minPrice: Tag,
  maxPrice: Tag,
  minYear: CalendarDays,
  maxYear: CalendarDays,
  beds: BedDouble,
  baths: Bath,
  directions: Compass,
  school: BookOpen,
  ac: Wind,
  discount: BadgePercent,
  ocean: Waves,
  foreclosure: Gavel,
  dock: Anchor,
  zone: LandPlot,
  development: Blocks,
}
export function Modal({ title, children, onClose, kind = '', sub }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'modal ' + kind}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <article>
        <div className="mhead">
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <button className="icon" onClick={onClose} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  )
}
export function ChatPanel({ s, go, send, show, remove, reset, analysis, busy, close }) {
  const [input, set] = useState(''),
    [scope, setScope] = useState('auto'),
    body = useRef(null),
    field = useRef(null)
  const keys = activeKeys(s.filters),
    f = s.filters
  useEffect(() => {
    const panel = body.current
    if (panel) {
      const latest = panel.querySelector('.exchange:last-of-type')
      panel.scrollTop =
        s.chat.length > 1 && latest
          ? panel.scrollTop + latest.getBoundingClientRect().top - panel.getBoundingClientRect().top
          : 0
    }
  }, [s.chat])
  function submit() {
    if (!input.trim()) return
    send(input.trim(), scope)
    setScope('auto')
    set('')
    field.current?.focus()
  }
  return (
    <aside className="panel">
      <div className="panel-head row">
        <span className="ai">
          <Sparkles size={17} fill="currentColor" />
        </span>
        <b>Agent</b>
        <span className="local">本地</span>
        <div className="space" />
        <button
          className="icon"
          title="新搜索"
          aria-label="新搜索"
          onClick={() => {
            set('')
            setScope('auto')
            reset()
          }}
        >
          <Plus />
        </button>
        <button className="icon mobile" onClick={close} aria-label="返回结果">
          <X />
        </button>
      </div>
      <div className="panel-body" ref={body}>
        {s.chat.length === 0 && (
          <section className="hello">
            <h3>这次想找什么房源？</h3>
            <p>用中文或英文描述条件，也可以直接编辑 Filters。搜索范围为当前批次。</p>
          </section>
        )}
        {s.chat.map((c, i) => (
          <div className="exchange" key={i}>
            <div className="question">{c.text}</div>
            <div className="answer">
              <Sparkles size={16} />
              <div>
                {c.kind === 'new' && <strong>新搜索 · </strong>}
                {c.kind === 'refine' && <strong>继续调整 · </strong>}
                <span className={c.error ? 'warning' : ''}>
                  {c.error ||
                    (i !== s.chat.length - 1
                      ? c.result || '已更新筛选条件。'
                      : busy
                        ? '正在检查这批房源…'
                        : c.explain
                          ? analysis.explanation
                          : analysis.counts)}
                </span>
                {c.error ? (
                  <button
                    className="textbtn replay"
                    onClick={() => {
                      set(c.text)
                      setScope('auto')
                      field.current.focus()
                    }}
                  >
                    修改这句话
                  </button>
                ) : (
                  !c.explain &&
                  c.kind !== 'edit' &&
                  (!c.kind || i < s.chat.length - 1) && (
                    <button
                      className="textbtn replay"
                      onClick={() => {
                        send(c.text, 'new')
                        setScope('auto')
                      }}
                    >
                      只用这句话新搜
                    </button>
                  )
                )}
                {c.explain && i === s.chat.length - 1 && !busy && (
                  <button className="textbtn replay" onClick={() => show('report')}>
                    按原因查看房源
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        <section className="filter-summary">
          <div className="row">
            <h3>筛选条件</h3>
            <span className="num">{keys.length}</span>
            <div className="space" />
            <button className="textbtn" onClick={() => show('filter')}>
              <SlidersHorizontal size={14} />
              编辑
            </button>
          </div>
          {keys.map((k) => {
            const I = icons[k]
            return (
              <div className="summary-line" key={k}>
                <button onClick={() => show('filter')}>
                  <I size={16} />
                  <span>{names[k]}</span>
                  <b>
                    {typeof f[k] === 'boolean'
                      ? f.preferences.includes(k)
                        ? '优先'
                        : '必须'
                      : label(k, f)}
                  </b>
                  {f.preferences.includes(k) && <em>偏好</em>}
                </button>
                <button className="icon sm" aria-label={'移除' + names[k]} onClick={() => remove(k)}>
                  <X size={14} />
                </button>
              </div>
            )
          })}
          {!keys.length && (
            <button className="btn addFilter" onClick={() => show('filter')}>
              <Plus size={15} />
              添加筛选条件
            </button>
          )}
        </section>
        {s.previous && (
          <button className="return" onClick={go}>
            <RotateCcw size={14} />
            撤销上次调整
          </button>
        )}
      </div>
      <div className="compose">
        <div className="quick row">
          <button onClick={() => show('scenario')}>
            <Sparkles size={14} />
            快捷搜索
          </button>
          <button
            onClick={() => {
              set(f.discount ? '取消评估价限制' : '低于评估价 15%')
              field.current.focus()
            }}
          >
            {f.discount ? '取消估值要求' : '低于评估价 15%'}
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <textarea
            aria-label="输入搜索条件"
            placeholder="输入需求，或调整当前条件…"
            value={input}
            rows={2}
            ref={field}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
          />
          <div className="row">
            <select
              className="scope"
              aria-label="搜索方式"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="auto">自动判断</option>
              <option value="new">新搜索</option>
              <option value="refine">继续调整</option>
            </select>
            <small>中 / EN · 本地规则</small>
            <div className="space" />
            <button type="submit" aria-label="发送" className="send" disabled={!input.trim()}>
              <ArrowUp size={19} />
            </button>
          </div>
        </form>
      </div>
    </aside>
  )
}
export function Scenarios({ onScenario }) {
  const pics = [Building2, BookOpen, BadgePercent, Anchor, Gavel, LandPlot, House]
  return (
    <div className="mbody">
      <p className="hint">选择一组新的 Filters，替换当前条件。仅搜索当前批次。</p>
      <div className="choices">
        {scenarios.map(([name, prompt], i) => {
          const I = pics[i]
          return (
            <button className="choice" key={name} onClick={() => onScenario(i)}>
              <I />
              <div>
                <b>{name}</b>
                <p>{prompt}</p>
              </div>
              <ChevronRight />
            </button>
          )
        })}
      </div>
    </div>
  )
}
const areas = [
  'Richmond',
  'White Rock',
  'South Surrey',
  'Vancouver',
  'Burnaby',
  'Surrey',
  'North Vancouver',
  'West Vancouver',
  'Langley',
  'Tsawwassen',
  'Delta',
  'Coquitlam',
  'New Westminster',
  'Port Moody',
  'Port Coquitlam',
  'Maple Ridge',
  'Pitt Meadows',
  'Ladner',
]
export function FilterForm({ filters, onApply, cities }) {
  const [f, set] = useState(filters),
    [city, setCity] = useState('')
  const change = (k, v) => set((x) => (k === 'mode' ? withMode(x, v) : toggle(x, k, v)))
  const problem = validateFilters(f)
  const addCity = () => {
    const value = city.trim()
    if (!value) return
    change('cities', [...new Set([...f.cities, value])])
    setCity('')
  }
  function field(k, title, placeholder, number = false) {
    return (
      <label className="field">
        {title}
        <input
          type={number ? 'number' : 'text'}
          min={number ? 0 : undefined}
          max={k === 'discount' ? 100 : undefined}
          step={number ? (k === 'baths' ? '0.5' : k === 'discount' ? 'any' : '1') : undefined}
          value={f[k] || ''}
          placeholder={placeholder}
          onChange={(e) => change(k, number ? Number(e.target.value) : e.target.value)}
        />
      </label>
    )
  }
  function pref(k) {
    const on = f.preferences.includes(k)
    return (
      <button
        type="button"
        onClick={() => change('preferences', flip(f.preferences, k))}
        className={'pref ' + (on ? 'soft' : '')}
        title="点击切换必需或偏好"
        aria-label={special[k] + (on ? '偏好' : '必需')}
      >
        {on ? '偏好' : '必需'}
      </button>
    )
  }
  function chips(key, values) {
    return (
      <div className="chipset">
        {Object.entries(values).map(([value, title]) => (
          <button
            type="button"
            key={value}
            aria-pressed={f[key] === value}
            onClick={() => change(key, value)}
          >
            {title}
          </button>
        ))}
      </div>
    )
  }
  const options = [...new Set([...cities, ...areas])].filter((v) => v && !f.cities.includes(v))
  return (
    <form
      className="filter-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (problem) return
        onApply({
          ...f,
          school: f.school.trim(),
          zone: f.zone.trim(),
          cities: city.trim() ? [...new Set([...f.cities, city.trim()])] : f.cities,
        })
      }}
    >
      <div className="mbody">
        <div className="block">
          <h3>基础条件</h3>
          {chips('mode', { '': '不限', sale: '在售', rent: '出租' })}
          {chips('type', { '': '不限', ...types })}
          <div className="field">
            地区 · 可多选
            <div className="chipset">
              {f.cities.map((c) => (
                <button
                  type="button"
                  aria-pressed="true"
                  key={c}
                  onClick={() => change('cities', flip(f.cities, c))}
                >
                  {c} <X size={13} />
                </button>
              ))}
            </div>
            <div className="row">
              <select
                aria-label="选择地区"
                value=""
                onChange={(e) => change('cities', [...f.cities, e.target.value])}
              >
                <option value="" disabled>
                  添加地区
                </option>
                {options.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                value={city}
                aria-label="其他地区"
                placeholder="其他地区"
                onChange={(e) => setCity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCity()
                  }
                }}
              />
              <button className="icon" type="button" onClick={addCity} aria-label="添加其他地区">
                <Plus />
              </button>
            </div>
          </div>
          <div className="fields filter-fields">
            {field('minPrice', f.mode === 'rent' ? '月租下限 · CAD' : '预算下限 · CAD', '不限', true)}
            {field('maxPrice', f.mode === 'rent' ? '月租上限 · CAD' : '预算上限 · CAD', '不限', true)}
            {field('beds', '最少卧室', '不限', true)}
            {field('baths', '最少卫浴', '不限', true)}
            {field('minYear', '建造年份从（含）', '如 1990', true)}
            {field('maxYear', '建造年份至（含）', '如 2010', true)}
          </div>
        </div>
        <div className="block">
          <h3>特殊要求</h3>
          <div className="row">
            {f.type === 'house'
              ? '后院朝向'
              : f.type === 'condo'
                ? '客厅朝向'
                : '朝向 · 独立屋看后院，公寓看客厅'}
            <div className="space" />
            {!!f.directions.length && pref('directions')}
          </div>
          <div className="chipset">
            {Object.entries(dirs).map(([k, d]) => (
              <button
                type="button"
                key={k}
                aria-pressed={f.directions.includes(k)}
                onClick={() => change('directions', flip(f.directions, k))}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="row">
            {field('school', '指定学区', '如 Semiahmoo Secondary')}
            {f.school && pref('school')}
          </div>
          <div className="row">
            {field('zone', 'Zoning', '如 R1')}
            {f.zone && pref('zone')}
          </div>
          <div className="row">
            {field('discount', '至少低于评估价 %', '如 15', true)}
            {field('assessmentYear', 'BC Assessment 年份', '按房源', true)}
            {!!f.discount && pref('discount')}
          </div>
          {['ac', 'ocean', 'dock', 'foreclosure', 'development'].map((k) => (
            <div className="feature row" key={k}>
              <label>
                <input type="checkbox" checked={f[k]} onChange={() => change(k, !f[k])} />
                {names[k]}
              </label>
              {f[k] && pref(k)}
            </div>
          ))}
          <p className="hint">点击「必需」可切换为「偏好」。偏好只影响推荐顺序。</p>
        </div>
      </div>
      <div className="mfoot">
        {problem && (
          <span className="warning" role="alert">
            {problem}
          </span>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            set(emptyFilters())
            setCity('')
          }}
        >
          清空条件
        </button>
        <button className="btn primary" disabled={!!problem}>
          应用筛选 <ArrowRight size={16} />
        </button>
      </div>
    </form>
  )
}
export function Importer({ incoming, onLoad, exists }) {
  const [text, set] = useState(incoming?.text || ''),
    [source, name] = useState(incoming ? 'Paragon 当前表格' : '粘贴数据')
  const [error, fail] = useState(''),
    [preview, read] = useState(null),
    [append, merge] = useState(false)
  const file = useRef()
  function previewText(t) {
    try {
      const r = parseListings(t)
      fail('')
      read(r)
    } catch (e) {
      fail(e.message)
      read(null)
    }
  }
  useEffect(() => {
    if (incoming) {
      set(incoming.text)
      name('Paragon 当前表格')
      previewText(incoming.text)
    }
  }, [incoming])
  async function fileOpen(f) {
    if (!f) return
    if (f.size > 15000000) {
      fail('请选择小于 15 MB 的文件')
      return
    }
    try {
      const t = await f.text()
      set(t)
      name(f.name)
      previewText(t)
    } catch {
      fail('无法读取文件，请尝试粘贴。')
    }
  }
  return (
    <>
      <div className="mbody">
        <div className="hint">
          仅导入获准使用的房源字段，数据保存在本机浏览器。请勿粘贴客户信息或私密备注。
        </div>
        <button
          className="drop"
          onClick={() => file.current.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            fileOpen(e.dataTransfer.files[0])
          }}
        >
          <FileSpreadsheet />
          <b>选择或拖入 CSV / TSV 文件</b>
          <small>Paragon → Spreadsheet → Export to CSV</small>
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".csv,.tsv,.txt"
          onChange={(e) => fileOpen(e.target.files[0])}
        />
        <button className="textbtn" onClick={() => download(csvHeader + '\r\n', 'listing-template.csv')}>
          <Download size={14} />
          下载空白模板
        </button>
        <label className="field paste">
          或直接粘贴含表头的房源数据
          <textarea
            value={text}
            placeholder="ML #,Address,City,List Price,Exposure,Public Remarks"
            onChange={(e) => {
              set(e.target.value)
              read(null)
              name('粘贴数据')
              fail('')
            }}
            rows="4"
          />
        </label>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        {preview && (
          <div className="import-preview">
            <b>{source}</b>
            <p>
              共 {preview.total} 行 · {preview.listings.length} 套独立房源 · 重复 {preview.duplicates} 行
              · 跳过 {preview.skipped} 行
            </p>
            {preview.listings.slice(0, 3).map((r) => (
              <p key={r.id}>
                {r.id}　{r.address}　{r.city}
              </p>
            ))}
            {preview.warnings.map((w) => (
              <p key={w} className="warning">
                {w}
              </p>
            ))}
            <p>仅分析本次读取的数据，未覆盖表格以外的房源。</p>
          </div>
        )}
        {exists && (
          <>
            <label className="row">
              <input type="checkbox" checked={append} onChange={() => merge(!append)} />
              追加到现有批次，同一 ML # 保留原记录
            </label>
            <p className="hint">
              {append
                ? '如要更新价格，请重新导入完整批次。'
                : '替换会清除原批次、收藏、核实记录与搜索历史。'}
            </p>
          </>
        )}
      </div>
      <div className="mfoot">
        <small>保存在此浏览器</small>
        {preview ? (
          <button className="btn primary" onClick={() => onLoad({ ...preview, name: source }, append)}>
            {append ? '追加' : exists ? '替换并导入' : '导入并分析'} {preview.listings.length} 套
          </button>
        ) : (
          <button className="btn primary" onClick={() => previewText(text)}>
            核对数据 <ArrowRight size={16} />
          </button>
        )}
      </div>
    </>
  )
}
export function HistoryList({ history, apply }) {
  return (
    <div className="mbody choices">
      {history.length === 0 && <p className="hint">更改条件后，上一轮筛选会保留在这里。</p>}
      {history.map((h, i) => (
        <button key={i} className="choice" onClick={() => apply(h)}>
          <History />
          <div>
            <b>{h.text}</b>
            <p>
              {new Date(h.time).toLocaleString('zh-CN', { hour12: false })} · {h.count} 套候选
            </p>
          </div>
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}
