import React, { useState } from 'react'
import {
  Heart,
  BedDouble,
  Bath,
  Scan,
  Check,
  CircleHelp,
  X,
  Building2,
  House,
  ExternalLink,
  Compass,
  Calculator,
  MapPinned,
  Pencil,
} from 'lucide-react'
import { special, dirs, groups, types, money, mediaSummary } from './model.js'
import { assessment, assessmentDetail, gapText, validAssessmentYear } from './assessment.js'
import { mapDisagrees, schoolMapHint } from './engine.js'
import { amountStep, measurements } from './budget.js'
import { validYear, MIN_YEAR, MAX_YEAR } from './year.js'
import { links } from './geo.js'
import { landReview, burnabyGuide } from './land.js'
import Orientation from './Orientation.jsx'
const states = { yes: '符合', unknown: '待核实', no: '不符合', conflict: '有冲突' }
function factLabel(c, r) {
  if (!special[c.key]) {
    if (c.key === 'minPrice' || c.key === 'maxPrice') {
      if (c.status === 'unknown') return '挂牌价待查'
      return c.key === 'minPrice' ? '低于预算下限' : '超出预算上限'
    }
    return c.label + (c.status === 'no' ? '不符' : '待查')
  }
  if (c.key === 'discount' && r.gap != null) return gapText(r.comparison, 1)
  if (r.override[c.key]) return special[c.key] + ' · 人工' + (c.status === 'yes' ? '确认' : '否定')
  if (c.key === 'development') return landReview(r)?.title || c.label
  if (c.key === 'zone' && (r.zone || r.zoneHint)) return 'Zoning ' + (r.zone || r.zoneHint)
  if (c.key === 'school') return c.evidence || c.label
  if (c.key === 'directions' && c.direction)
    return (r.type === 'house' ? '后院朝' : '客厅朝') + dirs[c.direction]
  return special[c.key] || c.label
}
export function Photo({ r }) {
  return r.photo != null ? (
    <img className="photo" loading="lazy" src={'/photos/' + r.photo + '.jpg'} alt="示例房源配图" />
  ) : (
    <div className="placeholder">
      {r.type === 'house' ? <House /> : <Building2 />}
      <span>{r.id}</span>
    </div>
  )
}
export function Summary({ r }) {
  const year = validYear(r.yearBuilt)
  return (
    <>
      <div className="price">
        {money(r.price)}
        {r.mode === 'rent' && <small> / 月</small>}
      </div>
      <div className="address" title={r.address}>
        {r.address || r.id}
      </div>
      <div className="area">
        {[r.area, r.city, types[r.type], year && year + ' 年建'].filter(Boolean).join(' · ') ||
          '位置待查'}
      </div>
      <div className="specs">
        <span>
          <BedDouble />
          {r.beds ?? '—'} 房
        </span>
        <i />
        <span>
          <Bath />
          {r.baths ?? '—'} 卫
        </span>
        <i />
        <span>
          <Scan />
          {r.sqft?.toLocaleString('en-CA') || '—'} ft²
        </span>
      </div>
    </>
  )
}
export function Listing({ r, isSaved, onSave, open, isNew }) {
  const checks = r.checks.filter((c) => {
    if (special[c.key]) return true
    if (c.key === 'maxPrice' && c.status === 'unknown' && r.checks.some((x) => x.key === 'minPrice'))
      return false
    return c.status !== 'yes'
  })
  const gap = r.gap
  return (
    <article className="listing">
      <button
        className="openListing"
        type="button"
        aria-label={'查看 ' + (r.address || r.id)}
        onClick={open}
      ></button>
      <div className="image">
        <Photo r={r} />
        <div className={'status ' + r.group}>
          <i />
          {r.checks.length ? groups[r.group] : '待筛选'}
        </div>
        <button
          aria-label={isSaved ? '取消收藏' : '收藏房源'}
          aria-pressed={isSaved}
          onClick={onSave}
          className="heart"
        >
          <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="card-body">
        <Summary r={r} />
        <div className="tags">
          {isNew && <span className="pill">新入选</span>}
          {checks.map((c) => {
            const I = c.status === 'yes' ? Check : c.status === 'no' ? X : CircleHelp
            const unverified =
              c.key === 'directions' &&
              !r.override.directions &&
              c.source === 'Exposure' &&
              c.status === 'yes'
            return (
              <span className={'pill ' + c.status} key={c.key} title={c.detail}>
                <I />
                {factLabel(c, r)}
                {unverified ? ' · 仅 Exposure' : c.status === 'unknown' && c.hasLead ? ' · 有线索' : ''}
              </span>
            )
          })}
          {!checks.length && (
            <span className="pill">
              {r.status || (r.mode === 'rent' ? '出租' : r.mode === null ? '买租待查' : '出售')} · {r.id}
            </span>
          )}
          {gap !== null && gap >= 0 && !checks.some((c) => c.key === 'discount') && (
            <span className="gaptext" title={'低于 ' + r.assessmentYear + ' BC Assessment'}>
              {gapText(r.comparison, 1)}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

const numericFields = {
  price: { min: amountStep, step: amountStep },
  assessed: { min: amountStep, step: amountStep },
  lotSqft: { min: amountStep, step: 'any' },
  lat: { min: -90, max: 90, step: 'any' },
  lng: { min: -180, max: 180, step: 'any' },
}
for (const { field, step } of measurements)
  numericFields[field] = { min: field === 'sqft' ? step : 0, step }

// Verification belongs to one drawing. Never validate a rejected drawing of
// the other type when correcting a room or yard direction.
function verifiedDrawing(yard, dir) {
  return {
    planDirection: yard ? null : dir,
    yardDirection: yard ? dir : null,
    planMatched: true,
    planHasNorth: true,
  }
}

function EditFacts({ r, apply }) {
  const [form, set] = useState({})
  const yearText = form.yearBuilt ?? (validYear(r.yearBuilt) || '')
  const year = validYear(yearText)
  const invalidYear = yearText !== '' && !year
  const put = (key, v) => set({ ...form, [key]: v, ...(key === 'mode' ? { price: null } : {}) })
  const val = (k) => (form[k] === undefined ? (r[k] ?? '') : (form[k] ?? ''))
  const invalidAssessment = val('assessmentYear') !== '' && !validAssessmentYear(val('assessmentYear'))
  const field = (k, name, kind = 'text') => (
    <label className="field">
      {name}
      <input
        type={kind}
        {...numericFields[k]}
        value={val(k)}
        onChange={(e) =>
          put(
            k,
            e.target.value === '' ? null : kind === 'number' ? Number(e.target.value) : e.target.value,
          )
        }
      />
    </label>
  )
  function select(k, name, choices) {
    return (
      <label className="field">
        {name}
        <select value={val(k)} onChange={(e) => put(k, e.target.value || null)}>
          <option value="">未知</option>
          {Object.entries(choices).map(([value, word]) => (
            <option key={value} value={value}>
              {word}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <form
      className="factform"
      onSubmit={(e) => {
        e.preventDefault()
        if (invalidYear || invalidAssessment) return
        const patch = { ...form }
        if (form.yearBuilt !== undefined) patch.yearBuilt = year || null
        if (form.planDirection !== undefined || (form.type !== undefined && form.type !== r.type))
          patch.planEvidence = null
        if (form.planDirection && val('type') !== 'house')
          Object.assign(patch, verifiedDrawing(false, form.planDirection))
        if (val('type') === 'house') delete patch.planDirection
        apply(patch)
      }}
    >
      <p className="hint">仅修改当前挂牌的本地副本。核对相同地址、Unit 与年份后再填写。</p>
      <div className="fields">
        {select('type', '房型', types)}
        {select('mode', '交易类型', { sale: '出售', rent: '出租' })}
        {field('city', 'City')}
        {field('price', val('mode') === 'rent' ? '月租 · CAD' : '挂牌价 · CAD', 'number')}
        {field('beds', '房', 'number')}
        {field('baths', '卫', 'number')}
        <div className="field">
          <label htmlFor="fact-year">建造年份</label>
          <input
            id="fact-year"
            inputMode="numeric"
            placeholder="如 2006"
            value={yearText}
            aria-invalid={invalidYear}
            aria-describedby={invalidYear ? 'fact-year-error' : undefined}
            onChange={(e) => put('yearBuilt', e.target.value)}
          />
          {invalidYear && (
            <span id="fact-year-error" className="warning">
              请输入 {MIN_YEAR} 至 {MAX_YEAR} 的年份，或留空。
            </span>
          )}
        </div>
        {field('sqft', '室内 ft²', 'number')}
        {field('school', '已核实学校')}
        {field('schoolYear', '学年')}
        {field('assessed', '评估总额 · CAD', 'number')}
        {field('assessmentYear', '评估年份')}
        {field('zone', 'Zoning')}
        {field('lotSqft', '地块 ft²', 'number')}
        {field('lat', '纬度', 'number')}
        {field('lng', '经度', 'number')}
        {val('type') === 'house' && (
          <label className="field">
            已核实位于 FTNA
            <select
              value={String(val('ftna'))}
              onChange={(e) => put('ftna', e.target.value === '' ? null : e.target.value === 'true')}
            >
              <option value="">待查</option>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          </label>
        )}
        {val('type') === 'house'
          ? field('rear', '后院朝向')
          : select('planDirection', '户型图客厅朝向', dirs)}
        {['ac', 'ocean', 'dock', 'foreclosure', 'development'].map((k) => (
          <label key={k} className="field">
            {special[k]}
            <select
              value={String(val(k))}
              onChange={(e) => put(k, e.target.value === '' ? null : e.target.value === 'true')}
            >
              <option value="">待核实</option>
              <option value="true">已确认有</option>
              <option value="false">已确认无</option>
            </select>
          </label>
        ))}
      </div>
      <label className="field">
        核实来源与备注
        <textarea
          rows={3}
          value={val('note')}
          onChange={(e) => put('note', e.target.value)}
          placeholder="例如 School Locator · 按门牌复核"
        />
      </label>
      {form.mode !== undefined && !val('price') && (
        <p className="hint">交易类型已变更，请重新填写对应价格。留空将标为待查。</p>
      )}
      {invalidAssessment && (
        <p className="warning" role="alert">
          评估年份需为四位年份，例如 2026。
        </p>
      )}
      <button className="btn primary" type="submit" disabled={invalidYear || invalidAssessment}>
        保存资料
      </button>
    </form>
  )
}
export function Detail({ r, trial, filters, review, apply, isSaved, onSave, clear, hasChanges }) {
  const [edit, set] = useState(false),
    [orient, show] = useState(false)
  // Opening a trial must keep its year and threshold. Recheck after edits to this listing.
  const comparison = !trial
    ? r.comparison
    : trial.row === r
      ? trial.comparison
      : assessment(r, trial.year, trial.comparison.threshold)
  const active = r.checks.filter((c) => special[c.key]),
    basic = r.checks.filter((c) => !special[c.key])
  const yard = r.type === 'house',
    land = landReview(r)
  const media = mediaSummary(r)
  return (
    <div className="mbody detail">
      <div className="image">
        <Photo r={r} />
        <div className={'status ' + r.group}>
          <i />
          {r.checks.length ? groups[r.group] : '待筛选'}
        </div>
        <button onClick={onSave} aria-pressed={isSaved} aria-label="收藏房源" className="heart">
          <Heart size={18} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="d-summary">
        <Summary r={r} />
      </div>
      <div className="row d-actions">
        <button className="btn" onClick={() => set(!edit)} disabled={orient}>
          <Pencil size={15} />
          {edit ? '收起编辑' : '核实资料'}
        </button>
        <button className="btn" onClick={() => show(!orient)} disabled={edit}>
          <Compass size={16} />
          {orient ? '收起方向工具' : yard ? '测后院朝向' : '测客厅朝向'}
        </button>
      </div>
      {media && <p className="hint">可查资料 · {media}。数量不代表已核实。</p>}
      {r.planEvidence && <p className="notice">{r.planEvidence}</p>}
      {r.note && <p className="notice">{r.note}</p>}
      {edit && (
        <EditFacts
          r={r}
          apply={(patch) => {
            apply(patch)
            set(false)
          }}
        />
      )}
      {orient && (
        <Orientation
          key={yard ? 'yard' : 'room'}
          yard={yard}
          onApply={(dir, index) => {
            apply({
              ...verifiedDrawing(yard, dir),
              planEvidence: [
                new Date().toLocaleDateString('en-CA'),
                yard ? '本机地块图' : '本机户型图',
                index && '本次选择第 ' + index + ' 张',
                (yard ? '后院' : '客厅') + '朝' + dirs[dir] + ' ' + dir,
              ]
                .filter(Boolean)
                .join(' · '),
            })
            show(false)
          }}
        />
      )}
      {r.planUrl?.startsWith('https://') && (
        <a className="external" href={r.planUrl} target="_blank" rel="noreferrer">
          打开 Floor Plan <ExternalLink size={14} />
        </a>
      )}
      <section className="block">
        <h3>{trial ? '当前筛选 · ' : ''}匹配依据</h3>
        {active.length === 0 && basic.length === 0 && (
          <p className="hint">当前没有筛选条件，显示本批次的所有房源。</p>
        )}
        {active.map((c) => {
          const status = c.status,
            manual = r.override[c.key]
          return (
            <div className="criterion" key={c.key}>
              <div className="row">
                <b>{c.label}</b>
                {filters.preferences.includes(c.key) && <small>偏好</small>}
                <div className="space" />
                <span className={'pill ' + status}>{states[status]}</span>
              </div>
              <p>{c.detail}</p>
              {c.key === 'development' && land && (
                <p>
                  <strong>R1 · {land.title}</strong> · 见下方「学区与土地」
                </p>
              )}
              <small>{c.source}</small>
              {c.key !== 'discount' && (
                <div className="manual">
                  {manual ? (
                    <button onClick={() => review(c.key, null)}>撤销人工核实</button>
                  ) : (
                    <>
                      <button onClick={() => review(c.key, 'yes')}>
                        <Check size={13} />
                        确认符合
                      </button>
                      <button onClick={() => review(c.key, 'no')}>
                        <X size={13} />
                        确认不符
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
        {!!basic.length && (
          <details open={basic.some((c) => c.status !== 'yes')}>
            <summary>基础条件 · {basic.length} 项</summary>
            {basic.map((c) => (
              <div className="data-line" key={c.key}>
                <span>
                  {c.label} · {c.detail}
                </span>
                <span className={'pill ' + c.status}>{states[c.status]}</span>
              </div>
            ))}
          </details>
        )}
      </section>
      <section className="block">
        <h3>
          <Calculator />
          BC Assessment
        </h3>
        <p>
          {r.assessed ? money(r.assessed) + ' · ' + (r.assessmentYear || '年份待查') : '未提供评估总额'}
        </p>
        {trial && (
          <b>
            {trial.year || '按房源年份'} · 试算低于估值 ≥ {comparison.threshold}% · 尚未应用
          </b>
        )}
        <p>{assessmentDetail(comparison)}</p>
        <a className="external" href="https://www.bcassessment.ca/" target="_blank" rel="noreferrer">
          BC Assessment <ExternalLink size={13} />
        </a>
      </section>
      <section className="block">
        <h3>
          <MapPinned />
          学区与土地
        </h3>
        {mapDisagrees(r, 'school') && (
          <p className="warning">地图学区提示 {schoolMapHint(r, r.school)}，请核对学年及门牌。</p>
        )}
        {mapDisagrees(r, 'zone') && (
          <p className="warning">地图分区提示 {r.zoneHint}，请复核最新地块资料。</p>
        )}
        {r.school && (
          <div className="data-line">
            <span>核实记录</span>
            <b>
              {r.school} · {r.schoolYear || '学年待核实'}
            </b>
          </div>
        )}
        <div className="data-line">
          <span>中学 · 地图初筛</span>
          <b>{r.schoolHint || '待核实'}</b>
        </div>
        <div className="data-line">
          <span>小学 · 地图初筛</span>
          <b>{r.elementaryHint || '待核实'}</b>
        </div>
        <div className="data-line">
          <span>Zoning</span>
          <b>{r.zone || (r.zoneHint ? r.zoneHint + ' · 地图初筛' : '待核实')}</b>
        </div>
        {r.lotSqft && (
          <div className="data-line">
            <span>地块面积</span>
            <b>{r.lotSqft.toLocaleString()} ft²</b>
          </div>
        )}
        {land && (
          <div className="notice land">
            <b>Burnaby R1 · {land.title}</b>
            <p>{land.detail}</p>
            <div className="external-list">
              <a className="external" target="_blank" rel="noreferrer" href={burnabyGuide}>
                市府 R1 指南 · 2026 年 7 月 <ExternalLink size={13} />
              </a>
              <a
                className="external"
                target="_blank"
                rel="noreferrer"
                href="https://gis.burnaby.ca/burnabymap/"
              >
                BurnabyMap <ExternalLink size={13} />
              </a>
            </div>
          </div>
        )}
        {r.info && <p>{r.info}</p>}
        {!r.info && <p>本地门牌未匹配。请核对城市、门牌和 Unit，或补充经纬度。</p>}
        <p>开发潜力需逐宗核对用途、地块、退距、基础设施和审批。规划用地不代表已获批。</p>
        <div className="external-list">
          {links(r.city).map((l) => (
            <a key={l.url} className="external" href={l.url} target="_blank" rel="noreferrer">
              {l.title}
              <ExternalLink size={13} />
            </a>
          ))}
          <a className="external" href="/geo/credits.txt" target="_blank" rel="noreferrer">
            地图来源与许可 <ExternalLink size={13} />
          </a>
        </div>
      </section>
      <section className="block">
        <h3>挂牌资料</h3>
        {Object.entries({
          Status: r.status,
          建造年份: validYear(r.yearBuilt) || '待查',
          Exposure: r.exposure,
          'Rear Yard': r.rear,
          图纸方向: yard ? r.yardDirection : r.planDirection,
          Features: r.features,
          View: r.view,
          'Public Remarks': r.remarks,
          公开照片说明: r.photoCaption,
        }).map(([key, value]) =>
          value ? (
            <div key={key}>
              <small>{key}</small>
              <p>{value}</p>
            </div>
          ) : null,
        )}
        {r.photo != null && <p className="hint">示例房源、地址与配图仅用于体验，和真实交易无关。</p>}
        {hasChanges && (
          <button
            className="btn"
            onClick={() => {
              clear()
              set(false)
              show(false)
            }}
          >
            还原这套房的核实记录
          </button>
        )}
      </section>
    </div>
  )
}
