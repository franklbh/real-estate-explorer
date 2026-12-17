import React, { useState, useMemo, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import {
  Search,
  Heart,
  History,
  Upload,
  SlidersHorizontal,
  Database,
  ChevronDown,
  ArrowDownUp,
  LayoutGrid,
  List,
  Download,
  ChevronRight,
  Trash2,
  ArrowUpRight,
  Sparkles,
  ArrowLeftRight,
  Calculator,
  ClipboardCheck,
  Check,
} from 'lucide-react'
import { useWorkspace } from './store.js'
import { emptyFilters, readSearch } from './engine.js'
import { report } from './report.js'
import { demo, scenarios } from './demo.js'
import { loadGeo } from './geo.js'
import {
  groups,
  names,
  initial,
  prepareListing,
  scorePrepared,
  retainedDecisions,
  appendDecisions,
  isCandidate,
  sorted,
  flip,
  identity,
  decision,
  activeKeys,
  label,
  toggle,
  moves,
  sheet,
  download,
} from './model.js'
import {
  ChatPanel,
  Modal,
  FilterForm,
  Importer,
  Scenarios,
  HistoryList,
  ColumnCoverage,
} from './controls.jsx'
import { Listing, Detail } from './Detail.jsx'
import Tools from './Tools.jsx'
import TaxJoin from './TaxJoin.jsx'
import './styles.css'

const side = new URLSearchParams(location.search).get('panel') === '1'
const keyNames = {
  filter: '编辑筛选条件',
  import: '导入房源',
  scenario: '快捷搜索',
  history: '搜索记录',
  data: '管理本地数据',
  tax: '补充 BC Assessment',
  clear: '清除本地数据',
  compare: '比较两轮结果',
  report: '筛选明细',
}
const geoReady = loadGeo()
const summary = (f) =>
  activeKeys(f)
    .map((k) => label(k, f))
    .join(' · ') || '全部房源'

// The two rounds share the same local evidence. Geography depends on the
// batch and corrected facts, never on budget or other search refinements.
function useAnalysis(s, source, geo) {
  const prepare = useMemo(() => {
    const prepared = []
    return (i) => (prepared[i] ??= prepareListing(source[i], s.facts, geo))
  }, [source, s.facts, geo])
  const inputs = useMemo(
    () => ({ filters: s.filters, manual: s.manual, prepare }),
    [s.filters, s.manual, prepare],
  )
  const [output, set] = useState(null)
  const completed = useRef()
  useEffect(() => {
    const rows = []
    const last = completed.current
    // A comparison must use the same batch, facts, map and manual decisions.
    const prior =
      last?.inputs.prepare === prepare &&
      last.inputs.manual === inputs.manual &&
      last.inputs.filters === s.previous?.filters
        ? last.rows
        : null
    let index = 0,
      timeout,
      nextPaint = 0
    function step() {
      const until = performance.now() + 12
      do {
        if (index >= source.length) break
        rows.push(scorePrepared(prepare(index++), inputs.filters, inputs.manual))
      } while (performance.now() < until && index % 150 !== 0)
      if (index === source.length) {
        completed.current = { rows, inputs }
        set({ rows, inputs, prior })
      } else {
        if (performance.now() >= nextPaint) {
          set({ rows: [...rows], inputs, prior })
          nextPaint = performance.now() + 80
        }
        timeout = setTimeout(step, 16)
      }
    }
    step()
    return () => clearTimeout(timeout)
  }, [inputs, source, prepare, s.previous])
  const rows = output?.inputs === inputs ? output.rows : []
  return { rows, prepare, prior: output?.prior, busy: rows.length < source.length }
}

function App({ s, update, error }) {
  const [geo, setGeo] = useState(null)
  const [tab, setTab] = useState('all'),
    [reason, setReason] = useState(''),
    [favorites, fav] = useState(false),
    [limit, more] = useState(36)
  const [sort, setSort] = useState('best'),
    [view, setView] = useState('grid')
  const [modal, show] = useState(''),
    [incoming, receive] = useState(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [selected, select] = useState(''),
    [mobile, expand] = useState(false)
  const [notice, notify] = useState('')
  const main = useRef(null)
  const imports = useRef(0)
  const source = s.batch?.listings || demo
  const { rows, busy, prepare, prior } = useAnalysis(s, source, geo)
  const analysis = useMemo(() => report(rows, s.filters, !s.batch), [rows, s.filters, s.batch])
  const { stats } = analysis
  const activeReason = (tab === 'review' ? analysis.review : analysis.reasons).find(
    ({ key }) => key === reason,
  )
  const picked = useMemo(() => new Set(s.picks), [s.picks])
  const favoriteRows = useMemo(() => rows.filter((r) => picked.has(r.uid)), [rows, picked])
  const selectedRow = useMemo(() => {
    if (!selected || modal !== 'detail') return null
    const known = rows.find((r) => r.uid === selected)
    if (known || !busy) return known
    const index = source.findIndex((x) => identity(x) === selected)
    return index < 0 ? null : scorePrepared(prepare(index), s.filters, s.manual)
  }, [selected, modal, rows, busy, source, prepare, s.filters, s.manual])
  const prev = s.previous
  const comparePrevious = !!prev && (!prev.fresh || modal === 'compare')
  const past = useMemo(() => {
    if (!comparePrevious || busy) return null
    return prior || source.map((_, i) => scorePrepared(prepare(i), prev.filters, s.manual))
  }, [comparePrevious, prev, source, prepare, s.manual, busy, prior])
  const change = useMemo(() => past && moves(past, rows), [past, rows])
  const newUids = useMemo(
    () => new Set(prev?.fresh ? [] : change?.added.map((x) => x.uid)),
    [prev, change],
  )
  const visible = useMemo(
    () =>
      sorted(
        favorites
          ? favoriteRows
          : rows.filter((r) =>
              activeReason
                ? activeReason.items.has(r)
                : tab === 'all'
                  ? isCandidate(r)
                  : tab === r.group,
            ),
        sort,
      ),
    [favorites, favoriteRows, rows, activeReason, tab, sort],
  )
  const repage = () => {
    more(36)
    main.current?.scrollTo(0, 0)
  }
  const close = () => {
    show('')
    receive(null)
  }
  const resetGroup = () => {
    setTab('all')
    setReason('')
    fav(false)
    expand(false)
    repage()
  }
  // A different batch may have the same ML #. Discard drafts from the old one.
  useEffect(() => {
    close()
    setToolsOpen(false)
    resetGroup()
  }, [s.batchRevision])
  const openDetail = (r) => {
    select(r.uid)
    show('detail')
  }
  useEffect(() => {
    geoReady.then(setGeo)
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(''), 4200)
      return () => clearTimeout(t)
    }
  }, [notice])
  useEffect(() => {
    if (!side || window.parent === window) return
    function listen(e) {
      if (
        e.source !== window.parent ||
        !/^chrome-extension:\/\/[a-p]{32}$/.test(e.origin) ||
        e.data?.type !== 'ree:import' ||
        typeof e.data.text !== 'string'
      )
        return
      setToolsOpen(false)
      receive({ text: e.data.text, sequence: ++imports.current })
      show('import')
      expand(false)
    }
    window.addEventListener('message', listen)
    window.parent.postMessage({ type: 'ree:ready' }, '*')
    return () => window.removeEventListener('message', listen)
  }, [])
  useEffect(() => {
    if (modal === 'detail' && !selectedRow) close()
  }, [selectedRow, modal])
  function snapshot() {
    // Keep each previous answer tied to the batch and filters at the time it was shown.
    const last = s.chat.at(-1)
    const chat =
      !last || last.error || busy
        ? s.chat
        : [
            ...s.chat.slice(0, -1),
            {
              ...last,
              result: last.explain ? analysis.explanation : analysis.counts,
            },
          ]
    return {
      filters: s.filters,
      text: summary(s.filters),
      count: stats.all,
      time: Date.now(),
      chat,
    }
  }
  function apply(filters, text, clearThread = false, kind = 'edit') {
    setToolsOpen(false)
    const prevSearch = snapshot()
    const chat = clearThread ? [] : prevSearch.chat.slice(-7)
    const history = [prevSearch, ...s.history].slice(0, 25)
    update({
      filters,
      chat: text ? [...chat, { text, kind }] : [],
      history,
      previous: { ...prevSearch, fresh: clearThread },
    })
    close()
    resetGroup()
  }
  function send(message, scope = 'auto') {
    const { filters, fresh, warnings, explain, reset } = readSearch(message, s.filters, scope)
    const same = JSON.stringify(filters) === JSON.stringify({ ...emptyFilters(), ...s.filters })
    if (explain || warnings.length || (same && !fresh)) {
      const reply = explain
        ? { explain: true }
        : {
            error: warnings.length
              ? warnings.join(' ') + ' 本次未应用，保留原条件。'
              : '筛选条件没有变化。可以点「编辑」核对，或问「其他的房子呢？」',
          }
      update({ chat: [...snapshot().chat.slice(-7), { text: message, ...reply }] })
      return
    }
    apply(filters, reset ? '' : message, fresh, fresh ? 'new' : 'refine')
  }
  function usePrevious(h) {
    const next = snapshot()
    update({
      filters: { ...emptyFilters(), ...h.filters },
      previous: null,
      history: [next, ...s.history].slice(0, 25),
      chat: h.chat || [],
    })
    resetGroup()
    close()
  }
  function importBatch({ batch, added, updated, conflicts }) {
    if (added != null) {
      update({ batch, manual: appendDecisions(s, batch), previous: null })
      notify('新增 ' + added + ' 套，补齐 ' + updated + ' 套，冲突 ' + conflicts + ' 套')
    } else {
      update({ ...initial(null), batch })
      notify('已导入 ' + batch.listings.length + ' 套，仅分析这批房源')
    }
    close()
    resetGroup()
  }
  const taxListings = useMemo(
    () => (modal === 'tax' ? source.map((x) => ({ ...x, ...s.facts[identity(x)] })) : []),
    [modal, source, s.facts],
  )
  function joinTax(patches) {
    const byId = new Map(patches.map((x) => [x.id, x]))
    const facts = { ...s.facts }
    for (const raw of source) {
      const patch = byId.get(raw.id)
      if (patch)
        facts[identity(raw)] = {
          ...facts[identity(raw)],
          assessed: patch.assessed,
          assessmentYear: patch.assessmentYear,
        }
    }
    update({ facts })
    close()
    notify('已补充 ' + patches.length + ' 套评估')
  }
  const save = (r) => update((x) => ({ picks: flip(x.picks, r.uid) }))
  const review = (key, value) => {
    const uid = selectedRow.uid
    update((x) => ({
      manual: { ...x.manual, [uid]: { ...x.manual[uid], [decision(key, x.filters)]: value } },
    }))
  }
  function changeFacts(patch) {
    const uid = selectedRow.uid
    const manual = { ...s.manual }
    manual[uid] = retainedDecisions(manual[uid], Object.keys(patch))
    update({ facts: { ...s.facts, [uid]: { ...s.facts[uid], ...patch } }, manual })
  }
  function clearFacts() {
    const manual = { ...s.manual },
      facts = { ...s.facts }
    delete manual[selected]
    delete facts[selected]
    update({ facts, manual })
  }
  function chooseScenario(i) {
    apply({ ...emptyFilters(), ...scenarios[i][2] }, scenarios[i][1], true, 'new')
  }
  const blank = () => apply(emptyFilters(), '', true)
  const chooseTab = (t) => {
    setReason('')
    setTab(t)
    repage()
  }
  return (
    <>
      <header>
        <div className="brand">
          <img src="/brand.svg" alt="" />
          <span>Real Estate Explorer</span>
        </div>
        <nav>
          <button className={!favorites ? 'here' : ''} onClick={resetGroup}>
            <Search />
            房源搜索
          </button>
          <button
            className={favorites ? 'here' : ''}
            onClick={() => {
              fav(true)
              expand(false)
              repage()
            }}
          >
            <Heart />
            收藏夹{picked.size > 0 && <span className="num">{picked.size}</span>}
          </button>
          <button onClick={() => show('history')}>
            <History />
            搜索记录
          </button>
        </nav>
        <div className="right-head">
          <button className="source" onClick={() => show('data')} aria-label="管理数据">
            <Database />
            {s.batch ? '本地批次' : '示例数据'}
            <ChevronDown size={13} />
          </button>
          <button className="btn primary" aria-label="导入房源" onClick={() => show('import')}>
            <Upload size={16} />
            <span>导入房源</span>
          </button>
          {side && (
            <a aria-label="打开独立网页" className="icon" href="/" target="_blank" rel="noreferrer">
              <ArrowUpRight />
            </a>
          )}
        </div>
      </header>
      <div className={'shell ' + (mobile ? 'show-agent' : '')}>
        <ChatPanel
          s={s}
          go={() => usePrevious(prev)}
          send={send}
          show={show}
          analysis={analysis}
          reset={blank}
          busy={busy}
          close={() => expand(false)}
          remove={(k) => apply(toggle(s.filters, k, emptyFilters()[k]), '移除' + names[k])}
        />
        <main ref={main}>
          <div className="results">
            {error && <p className="warning">{error}</p>}
            <div className="main-head">
              <div>
                <h1>
                  {favorites ? '收藏夹' : '房源结果'}
                  <span>{favorites ? favoriteRows.length : stats.all}</span>
                </h1>
                <div className="progress" aria-live="polite">
                  <span className={busy ? 'spinner' : 'complete'}>
                    {!busy && <Check size={10} strokeWidth={3} />}
                  </span>
                  {busy ? '分析中' : '已分析'} {rows.length} / {source.length} 套 <span>·</span>{' '}
                  {s.batch ? '仅当前批次' : '大温地区 · 示例数据'}
                  <button className="textbtn verify" disabled={busy} onClick={() => setToolsOpen(true)}>
                    <ClipboardCheck size={14} />
                    核实工具
                  </button>
                  {!favorites && !busy && (
                    <button className="textbtn" onClick={() => show('report')}>
                      筛选明细
                    </button>
                  )}
                </div>
              </div>
              <div className="tools">
                <button className="btn mobile" onClick={() => expand(true)}>
                  <Sparkles size={16} />
                  Agent
                </button>
                {prev && !favorites && (
                  <button
                    className="btn compare"
                    disabled={busy}
                    onClick={() => show('compare')}
                    aria-label="比较筛选条件"
                  >
                    <ArrowLeftRight size={15} />
                    <span>比较</span>
                  </button>
                )}
                <button
                  className="btn export"
                  disabled={!visible.length || busy}
                  onClick={() =>
                    download(sheet(visible), 'RE-Explorer-' + (favorites ? 'Shortlist' : tab) + '.csv')
                  }
                  title="导出当前分组 CSV"
                  aria-label="导出当前分组"
                >
                  <Download size={16} />
                  <span>导出</span>
                </button>
                <button className="btn" onClick={() => show('filter')} aria-label="筛选">
                  <SlidersHorizontal size={16} />
                  <span>筛选</span>
                  {!!activeKeys(s.filters).length && <i>{activeKeys(s.filters).length}</i>}
                </button>
              </div>
            </div>
            {s.batch && (
              <div className="notice">
                数据仅限导入的 {source.length} 套。扩大地区或预算时，请先在 Paragon 补充房源。
                <button className="textbtn" onClick={() => show('data')}>
                  查看范围
                </button>
              </div>
            )}
            <div className="toolbar">
              {favorites ? (
                <div className="short-label">已收藏 · 显示全部匹配状态</div>
              ) : (
                <div className="tabs" role="group" aria-label="结果分组">
                  {Object.entries(groups).map(([k, t]) => (
                    <button key={k} aria-pressed={tab === k} onClick={() => chooseTab(k)}>
                      {t}
                      <span>{stats[k]}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="sorts">
                <label>
                  <ArrowDownUp size={15} />
                  <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="best">推荐排序</option>
                    <option value="up">价格升序</option>
                    <option value="down">价格降序</option>
                    <option value="gap">估值差幅</option>
                  </select>
                  <ChevronDown size={13} />
                </label>
                <div className="views">
                  <button
                    aria-label="网格视图"
                    aria-pressed={view === 'grid'}
                    onClick={() => setView('grid')}
                  >
                    <LayoutGrid />
                  </button>
                  <button
                    aria-label="列表视图"
                    aria-pressed={view === 'list'}
                    onClick={() => setView('list')}
                  >
                    <List />
                  </button>
                </div>
              </div>
            </div>
            {tab === 'unknown' && !favorites && (
              <p className="notice">这些房源还没有足够的线索判断特殊要求。可以打开详情逐项补充资料。</p>
            )}
            {activeReason && !favorites && (
              <div className="notice">
                {tab === 'review' ? '待核实' : '首个不符条件'} · {activeReason.label} ·{' '}
                {activeReason.count} 套
                <button className="textbtn" onClick={() => chooseTab(tab)}>
                  查看所有{groups[tab]}
                </button>
              </div>
            )}
            {!visible.length && !busy && (
              <div className="empty">
                {favorites ? <Heart /> : <Search />}
                <h3>{favorites ? '还没有收藏房源' : '这组暂时没有房源'}</h3>
                <p>
                  {favorites
                    ? '点击房源图片上的爱心，就能在这里集中查看。'
                    : '当前只检查了这批房源。试着调整条件，或查看其他分组。'}
                </p>
                <button className="btn" onClick={favorites ? resetGroup : () => show('filter')}>
                  {favorites ? '查看房源' : '调整条件'}
                </button>
                {!favorites && stats.unknown > 0 && (
                  <button className="textbtn" onClick={() => chooseTab('unknown')}>
                    查看 {stats.unknown} 套暂无资料的房源
                  </button>
                )}
              </div>
            )}
            <div className={'cards ' + view}>
              {visible.slice(0, limit).map((r) => (
                <Listing
                  r={r}
                  key={r.uid}
                  isSaved={picked.has(r.uid)}
                  onSave={() => save(r)}
                  open={() => openDetail(r)}
                  isNew={newUids.has(r.uid)}
                />
              ))}
            </div>
            {visible.length > limit && (
              <button className="btn more" onClick={() => more(limit + 36)}>
                查看更多 · 还有 {visible.length - limit} 套
              </button>
            )}
            {!!visible.length && (
              <div className="end">
                {s.batch ? '本地分析 · 请核实挂牌状态、地址与来源' : '演示用虚构房源 · 图片仅供示意'}
              </div>
            )}
          </div>
        </main>
      </div>
      {!!notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {toolsOpen && (
        <Modal title="核实工具" onClose={() => setToolsOpen(false)} kind="toolbox">
          <Tools
            rows={rows}
            visible={visible}
            filters={s.filters}
            geo={geo}
            demo={!s.batch}
            open={openDetail}
            join={() => show('tax')}
            apply={(f) => apply(f, '调整筛选条件 · ' + summary(f))}
          />
        </Modal>
      )}
      {!!modal && (
        <Modal
          key={modal + (incoming?.sequence || '')}
          title={modal === 'detail' ? '房源详情' : keyNames[modal]}
          sub={modal === 'detail' ? selectedRow?.id : undefined}
          kind={['filter', 'detail'].includes(modal) ? 'drawer' : ''}
          onClose={close}
        >
          {modal === 'filter' && (
            <FilterForm
              filters={s.filters}
              cities={source.map((r) => r.city)}
              onApply={(f) => apply(f, '调整筛选条件 · ' + summary(f))}
            />
          )}
          {modal === 'detail' && selectedRow && (
            <Detail
              key={selectedRow.uid}
              r={selectedRow}
              filters={s.filters}
              isSaved={picked.has(selected)}
              onSave={() => save(selectedRow)}
              review={review}
              apply={changeFacts}
              clear={clearFacts}
              hasChanges={s.manual[selected] || s.facts[selected]}
            />
          )}
          {modal === 'import' && <Importer incoming={incoming} onLoad={importBatch} current={s.batch} />}
          {modal === 'scenario' && <Scenarios onScenario={chooseScenario} />}
          {modal === 'history' && <HistoryList history={s.history} apply={usePrevious} />}
          {modal === 'report' && (
            <div className="mbody report">
              <p className="hint">{analysis.basis}</p>
              <p>{analysis.counts}</p>
              {[
                ['review', analysis.review, '同一套可能需要核实多项。点击项目查看房源。'],
                ['no', analysis.reasons, '每套只按第一个未通过的必需条件统计。点击原因查看房源。'],
              ].map(
                ([group, entries, help]) =>
                  entries.length > 0 && (
                    <section key={group}>
                      <h3>
                        {groups[group]} · {stats[group]} 套
                      </h3>
                      <p className="hint">{help}</p>
                      {entries.map(({ key, label, count }) => (
                        <button
                          key={key}
                          className="choice"
                          onClick={() => {
                            resetGroup()
                            setTab(group)
                            setReason(key)
                            close()
                          }}
                        >
                          <b>{label}</b>
                          <span className="space" />
                          {count} 套<ChevronRight />
                        </button>
                      ))}
                    </section>
                  ),
              )}
              {stats.unknown > 0 && (
                <button
                  className="choice"
                  onClick={() => {
                    resetGroup()
                    setTab('unknown')
                    close()
                  }}
                >
                  <b>暂无资料</b>
                  <span className="space" />
                  {stats.unknown} 套<ChevronRight />
                </button>
              )}
            </div>
          )}
          {modal === 'tax' && <TaxJoin listings={taxListings} onApply={joinTax} />}
          {modal === 'compare' && prev && change && (
            <div className="mbody compare-body">
              <small>上一轮</small>
              <p>{prev.text}</p>
              <small>本轮</small>
              <p>{summary(s.filters)}</p>
              <p className="hint">使用当前同批房源与核实记录，比较两组条件。新增候选含待核实房源。</p>
              {Object.entries({ added: '新入选', removed: '退出候选', changed: '匹配状态变化' }).map(
                ([k, t]) => (
                  <div key={k}>
                    <h3>
                      {t} · {change[k].length}
                    </h3>
                    {change[k].map((x) => (
                      <button key={x.uid} className="choice" onClick={() => openDetail(x)}>
                        {x.address || x.id}
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                ),
              )}
              <button className="btn" onClick={() => usePrevious(prev)}>
                恢复上一轮筛选
              </button>
            </div>
          )}
          {modal === 'data' && (
            <div className="mbody choices">
              <div className="hint">
                {s.batch ? (
                  <>
                    {s.batch.name} · 共 {s.batch.total} 行，保留 {source.length} 套，重复{' '}
                    {s.batch.duplicates} 行，其中冲突 {s.batch.conflicts || 0} 行，跳过 {s.batch.skipped}{' '}
                    行。
                    <ColumnCoverage batch={s.batch} />
                    {s.batch.warnings.map((w, i) => (
                      <p key={i}>{w}</p>
                    ))}
                  </>
                ) : (
                  '正在使用 ' +
                  source.length +
                  ' 套虚构房源，涵盖大温不同地区。可用快捷搜索体验各类条件。'
                )}
              </div>
              <button className="choice" onClick={() => show('import')}>
                <Upload />
                <div>
                  <b>导入房源</b>
                  <p>读取 CSV，或粘贴 Paragon 表格</p>
                </div>
                <ChevronRight />
              </button>
              <button className="choice" onClick={() => show('tax')}>
                <Calculator />
                <div>
                  <b>补充 BC Assessment</b>
                  <p>按 PID 或 ML # 匹配另一张评估表</p>
                </div>
                <ChevronRight />
              </button>
              <button className="choice" onClick={() => show('scenario')}>
                <Sparkles />
                <div>
                  <b>快捷搜索</b>
                  <p>学区、朝向、A/C、海景、法拍和开发潜力</p>
                </div>
                <ChevronRight />
              </button>
              <button className="choice" onClick={() => show('clear')}>
                <Trash2 />
                <div>
                  <b>清除本地数据</b>
                  <p>恢复初始示例</p>
                </div>
                <ChevronRight />
              </button>
              <p className="hint">
                房源及搜索记录保存在本机当前浏览器。分析使用本地规则。外部核实链接由你主动打开。
              </p>
            </div>
          )}
          {modal === 'clear' && (
            <>
              <div className="mbody">
                将删除这份本地批次、搜索记录、收藏和核实结果，恢复示例数据。此操作无法撤销。
              </div>
              <div className="mfoot">
                <button className="btn" onClick={close}>
                  取消
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    update(initial())
                    close()
                    resetGroup()
                  }}
                >
                  确认清除
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
function Workspace() {
  const [s, update, error] = useWorkspace()
  return s ? (
    <App s={s} update={update} error={error} />
  ) : (
    <div className="loading">正在打开本地工作区…</div>
  )
}
createRoot(document.getElementById('root')).render(<Workspace />)
