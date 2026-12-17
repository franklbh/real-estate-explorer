import React, { useMemo, useState } from 'react'
import TableInput from './TableInput.jsx'
import { Download } from 'lucide-react'
import { download, money } from './model.js'
import { taxBatch, taxTemplate } from './taxJoin.js'

// Group for manual review, independently of the provider's search limit.
const groupSize = 10
function PendingPids({ pids }) {
  const [start, select] = useState(0)
  const offset = start < pids.length ? start : 0
  return (
    <details className="coverage">
      <summary>Paragon Tax 待查 · {pids.length} 个 PID</summary>
      <p className="hint">
        仅列出整批出售房源中缺总额或评估年的唯一 PID。没有 PID 可按 ML # 补表。
        多地块、重复或资料冲突的请单独核实。
      </p>
      {pids.length > groupSize && (
        <select
          aria-label="待查 PID 分组"
          value={offset}
          onChange={(e) => select(Number(e.target.value))}
        >
          {Array.from({ length: Math.ceil(pids.length / groupSize) }, (_, i) => {
            const first = i * groupSize
            return (
              <option key={first} value={first}>
                第 {first + 1} 至 {Math.min(first + groupSize, pids.length)} 个 PID
              </option>
            )
          })}
        </select>
      )}
      {pids.length > 0 && (
        <label className="field">
          点选后复制到 Tax → British Columbia → PropertyID。请按会员页提示分批核对，网页不会自动提交。
          <input
            aria-label="待查 PropertyID"
            readOnly
            value={pids.slice(offset, offset + groupSize).join(',')}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
        </label>
      )}
    </details>
  )
}

export default function TaxJoin({ listings, onApply }) {
  const [text, setText] = useState('')
  const [fileError, setFileError] = useState('')
  const batch = useMemo(() => taxBatch(listings), [listings])
  const report = useMemo(() => {
    if (!text.trim()) return null
    try {
      return batch.preview(text)
    } catch (error) {
      return { error: error.message }
    }
  }, [batch, text])

  const patches = report?.patches || []
  const issues = report?.issues || []
  const preview = (p) => (
    <p key={p.id}>
      {p.id}　{p.assessmentYear} 年　{money(p.assessed)}
      <br />
      {batch.addressOf(p.id) || '缺地址，请另核实物业与 Unit'}
    </p>
  )
  return (
    <>
      <div className="mbody">
        <p className="hint">
          按 PID 或 ML # 精确匹配本批次。请使用 BC Assessment 总额和评估年，勿填地税或 Tax Year。
        </p>
        <PendingPids pids={batch.pendingPids} />
        <TableInput
          title="选择或拖入评估表 CSV / TSV"
          hint="Actual Total · Assessment Year"
          label="或粘贴带表头的评估表"
          placeholder="ML #,PID,Actual Total,Assessment Year,Multi Parcel"
          value={text}
          onChange={(contents, _, error = '') => {
            setFileError(error)
            setText(contents)
          }}
        >
          <button
            type="button"
            className="textbtn"
            onClick={() => download('\uFEFF' + taxTemplate(listings), 'assessment-template.csv')}
          >
            <Download size={14} />
            下载含本批次编号的模板
          </button>
        </TableInput>
        {(fileError || report?.error) && (
          <p className="warning" role="alert">
            {fileError || report.error}
          </p>
        )}
        {report?.patches && (
          <div className="import-preview">
            <p role="status">
              <b>可补充 {patches.length} 套</b> · 已一致 {report.unchanged} 套 · 跳过 {issues.length} 行
            </p>
            {patches.slice(0, 3).map(preview)}
            {patches.length > 3 && (
              <details>
                <summary>查看另外 {patches.length - 3} 套</summary>
                {patches.slice(3).map(preview)}
              </details>
            )}
            {issues.slice(0, 3).map((i) => (
              <p className="warning" key={i.row}>
                第 {i.row} 行 · {i.reason}
              </p>
            ))}
            {issues.length > 3 && (
              <details>
                <summary>查看另外 {issues.length - 3} 条跳过原因</summary>
                {issues.slice(3).map((i) => (
                  <p className="warning" key={i.row}>
                    第 {i.row} 行 · {i.reason}
                  </p>
                ))}
              </details>
            )}
          </div>
        )}
      </div>
      <div className="mfoot">
        <small>保留已有评估记录</small>
        <button
          type="button"
          className="btn primary"
          disabled={!patches.length}
          onClick={() => onApply(patches)}
        >
          应用 {patches.length} 套评估
        </button>
      </div>
    </>
  )
}
