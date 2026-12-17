import React, { useState } from 'react'
import { ArrowUpRight, TableProperties } from 'lucide-react'
import { pageColumns } from './columns.js'
import { readVisibleResults } from './capture.js'

const instructions = '读取已加载行，含未勾选行。整批请用「导入房源」。'

export default function PanelToolbar({ onPreview }) {
  const [reading, setReading] = useState(false)
  const [status, setStatus] = useState(instructions)

  async function analyze() {
    setReading(true)
    setStatus('正在读取当前 Paragon 表格…')
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (!tab?.url || !/^https:\/\/(?:[\w-]+\.)*paragonrels\.com\//i.test(tab.url)) {
        setStatus('请在 Paragon 结果页重新点插件图标，或用「导入房源」选择文件。')
        return
      }
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: readVisibleResults,
        args: [pageColumns],
      })
      if (!result?.text) {
        setStatus(result?.error || '无法读取结果表，请改用 CSV 或粘贴。')
        return
      }
      if (document.querySelector('dialog[open]')) {
        setStatus('请先完成当前操作，再点 Analyze Results。')
        return
      }
      setStatus('已读取当前表格 ' + result.count + ' 行，含未勾选行。不会自动翻页。')
      onPreview(result.text)
    } catch {
      setStatus('读取失败。请在结果页重新点插件图标，或用「导入房源」选择文件。')
    } finally {
      setReading(false)
    }
  }

  return (
    <section className="paragon-tools" aria-label="Paragon">
      <div className="row">
        <button id="analyze" type="button" className="btn primary" disabled={reading} onClick={analyze}>
          <TableProperties size={16} /> Analyze Results
        </button>
        <a href="index.html" target="_blank" className="textbtn" rel="noreferrer">
          打开大窗口 <ArrowUpRight size={15} />
        </a>
      </div>
      <p id="status" role="status">
        {status}
      </p>
    </section>
  )
}
