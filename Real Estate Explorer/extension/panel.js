import { pageColumns } from './columns.js'
import { readVisibleResults } from './capture.js'

const appOrigin = 'http://127.0.0.1:4173'
const frame = document.querySelector('iframe')
const status = document.querySelector('#status')
const analyze = document.querySelector('#analyze')
const offline = document.querySelector('#offline')

const timeout = setTimeout(() => {
  status.textContent = '尚未连接到本机 Real Estate Explorer。'
  offline.hidden = false
}, 5000)

window.addEventListener('message', (event) => {
  if (
    event.origin !== appOrigin ||
    event.source !== frame.contentWindow ||
    event.data?.type !== 'ree:ready'
  )
    return
  clearTimeout(timeout)
  offline.hidden = true
  analyze.disabled = false
  status.textContent = '请确认获准使用。仅读取当前结果表已呈现的行，含未勾选行，不翻页。'
})
frame.src = appOrigin + '/?panel=1'

analyze.addEventListener('click', async () => {
  analyze.disabled = true
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url || !/^https:\/\/(?:[\w-]+\.)*paragonrels\.com\//i.test(tab.url)) {
      status.textContent = '请在 Paragon 结果页点击工具栏中的扩展图标，或直接导入 CSV。'
      return
    }
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readVisibleResults,
      args: [pageColumns],
    })
    if (!result?.text) {
      status.textContent = result?.error || '无法读取结果表，请改用 CSV 或粘贴。'
      return
    }
    frame.contentWindow.postMessage({ type: 'ree:import', text: result.text }, appOrigin)
    status.textContent =
      '已读取当前表格 ' + result.count + ' 行，含未勾选行。请核对范围和 ML # 后再导入。'
  } catch {
    status.textContent = '读取失败。请在结果页重新点击扩展图标，或改用 CSV。'
  } finally {
    analyze.disabled = false
  }
})
