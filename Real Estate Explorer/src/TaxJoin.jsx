import React, { useMemo, useState } from 'react'
import TableInput from './TableInput.jsx'
import { Download } from 'lucide-react'
import { download, money } from './model.js'
import { prepareTaxJoin, taxTemplate } from './taxJoin.js'

export default function TaxJoin({ listings, onApply }) {
  const [text, setText] = useState('')
  const [fileError, setFileError] = useState('')
  const report = useMemo(() => {
    if (!text.trim()) return null
    try {
      return prepareTaxJoin(listings, text)
    } catch (error) {
      return { error: error.message }
    }
  }, [listings, text])

  const patches = report?.patches || []
  const issues = report?.issues || []
  return (
    <>
      <div className="mbody">
        <p className="hint">
          按 PID 或 ML # 精确匹配本批次。请使用 BC Assessment 总额和评估年，勿填地税或 Tax Year。
        </p>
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
            {patches.slice(0, 3).map((p) => (
              <p key={p.id}>
                {p.id}　{p.assessmentYear} 年　{money(p.assessed)}
              </p>
            ))}
            {patches.length > 3 && (
              <details>
                <summary>查看另外 {patches.length - 3} 套</summary>
                {patches.slice(3).map((p) => (
                  <p key={p.id}>
                    {p.id}　{p.assessmentYear} 年　{money(p.assessed)}
                  </p>
                ))}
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
